import type { RemoteIdentity } from "@main/types/remote-access/auth.types";
import type { RealtimeTickets, RuntimeApiOptions, SocketPeer } from "@main/types/remote-access/http/runtime.types";
import type { AttachedTerminal } from "@main/types/remote-access/workbench.types";
import { REALTIME_CLOSE_CODES } from "@shared/remote-access/constants";
import { terminalClientMessageSchema } from "@shared/remote-access/workbench";
import type { TerminalServerMessage } from "@shared/types/remote-access/workbench.types";
import { createSocketAuth } from "./socketAuth";

/** Output within this time goes out together. */
const BATCH_MS = 12;
/** How soon to try again while the connection is still busy with earlier output. */
const BUSY_MS = 50;
const MAX_MESSAGES_PER_MINUTE = 6_000;

/** One terminal's live output and input. Output is read at the pace of the connection, so a noisy command skips ahead instead of queueing. */
export function attachTerminalStream(options: RuntimeApiOptions, tickets: RealtimeTickets, peer: SocketPeer<TerminalServerMessage>, identity: RemoteIdentity): void {
  let terminal: AttachedTerminal | null = null;
  let sent = 0;
  let ended = false;
  let closed = false;
  let flushTimer: ReturnType<typeof setTimeout> | null = null;
  let messages = 0;
  let windowStart = options.now();
  const stop = (): void => {
    closed = true;
    if (flushTimer) clearTimeout(flushTimer);
    terminal?.detach();
    auth.stop();
  };
  const close = (code: number): void => { if (!closed) { stop(); peer.close(code); } };
  const auth = createSocketAuth({ options, tickets, identity, onExpired: () => close(REALTIME_CLOSE_CODES.authExpired) });

  const flush = (): void => {
    flushTimer = null;
    if (closed || !terminal || ended) return;
    if (!auth.allowed()) { close(REALTIME_CLOSE_CODES.authExpired); return; }
    if (peer.busy()) { schedule(BUSY_MS); return; }
    const status = terminal.status();
    if (!status) { ended = true; peer.send({ type: "missing" }); return; }
    const output = terminal.read(sent);
    if (output) { sent = output.end; peer.send({ type: "output", ...output }); }
    if (status.exitCode !== null) { ended = true; peer.send({ type: "exit", exitCode: status.exitCode }); }
  };
  function schedule(delayMs: number): void { flushTimer ??= setTimeout(flush, delayMs); }

  peer.onClose(stop);
  peer.onMessage((text) => {
    if (closed) return;
    if (!auth.allowed()) { close(REALTIME_CLOSE_CODES.authExpired); return; }
    if (options.now() - windowStart >= 60_000) { messages = 0; windowStart = options.now(); }
    if (++messages > MAX_MESSAGES_PER_MINUTE) { close(REALTIME_CLOSE_CODES.overloaded); return; }
    let input: unknown;
    try { input = JSON.parse(text); } catch { close(REALTIME_CLOSE_CODES.forbidden); return; }
    const parsed = terminalClientMessageSchema.safeParse(input);
    if (!parsed.success) { close(REALTIME_CLOSE_CODES.forbidden); return; }
    const message = parsed.data;
    switch (message.type) {
      case "ping": peer.send({ type: "pong" }); return;
      case "auth": {
        const authExpiresAt = auth.renew(message.ticket);
        if (authExpiresAt) peer.send({ type: "authenticated", authExpiresAt });
        else close(REALTIME_CLOSE_CODES.forbidden);
        return;
      }
      case "open":
        terminal?.detach();
        ended = false;
        sent = message.after;
        terminal = options.terminals?.attach(message.terminalId, () => schedule(BATCH_MS)) ?? null;
        if (terminal) flush(); else peer.send({ type: "missing" });
        return;
      case "input": terminal?.write(message.data); return;
      case "resize": terminal?.resize(message); return;
    }
  });
  if (!auth.allowed()) { close(REALTIME_CLOSE_CODES.forbidden); return; }
  peer.send({ type: "authenticated", authExpiresAt: auth.arm() });
}
