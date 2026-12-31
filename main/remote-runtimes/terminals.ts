import type { RemoteTerminals, RemoteTerminalsOptions, TerminalConnection, TerminalLink } from "@main/types/remote-runtimes/terminals.types";
import { terminalServerMessageSchema, WORKBENCH_LIMITS } from "@shared/remote-access/workbench";
import type { TerminalServerMessage } from "@shared/types/remote-access/workbench.types";

/** Kept here so a reloaded window can redraw without asking the other computer again. */
const RECENT_OUTPUT = 256 * 1024;
const RETRY_MS = [500, 1_000, 2_000, 5_000];
const PING_MS = 25_000;
/** Two pings without an answer. */
const SILENT_MS = 60_000;
/** Clears the screen and scrollback, for output that replaces what was shown. */
const RESET = "\u001bc";

/** Splits input to fit one message each, never inside a character. */
export function splitInput(data: string, size: number = WORKBENCH_LIMITS.terminalInput): string[] {
  const parts: string[] = [];
  for (let start = 0; start < data.length;) {
    let end = Math.min(start + size, data.length);
    const last = data.charCodeAt(end - 1);
    if (end < data.length && last >= 0xd800 && last <= 0xdbff) end -= 1;
    parts.push(data.slice(start, end));
    start = end;
  }
  return parts;
}

export function createRemoteTerminals({ session, openSocket, schedule, now, onEvent }: RemoteTerminalsOptions): RemoteTerminals {
  const connections = new Map<string, TerminalConnection>();

  const report = (terminalId: string, connection: TerminalConnection, status: TerminalConnection["status"]): void => {
    connection.status = status;
    onEvent(terminalId, status);
  };
  const release = (connection: TerminalConnection): void => {
    connection.cancelRetry?.();
    connection.cancelRetry = null;
    const { link } = connection;
    connection.link = null;
    for (const cancel of link?.timers ?? []) cancel();
    link?.socket?.close(1000);
  };
  const connect = (terminalId: string, connection: TerminalConnection): void => {
    release(connection);
    const link: TerminalLink = { socket: null, open: false, heardAt: now(), timers: new Set(), send(message) { if (link.open) link.socket?.send(JSON.stringify(message)); } };
    connection.link = link;
    const current = (): boolean => connection.link === link;
    const later = (work: () => void, delayMs: number): void => {
      const cancel = schedule(() => { link.timers.delete(cancel); if (current()) work(); }, delayMs);
      link.timers.add(cancel);
    };
    const lost = (): void => {
      if (!current()) return;
      release(connection);
      report(terminalId, connection, { kind: "reconnecting" });
      const delay = RETRY_MS[Math.min(connection.attempts, RETRY_MS.length - 1)];
      connection.attempts += 1;
      connection.cancelRetry = schedule(() => connect(terminalId, connection), delay);
    };
    const renew = async (): Promise<void> => {
      try {
        const { ticket } = await session.client.realtimeTicket();
        if (current()) link.send({ type: "auth", ticket });
      } catch { lost(); }
    };
    const ping = (): void => {
      if (now() - link.heardAt > SILENT_MS) { lost(); return; }
      link.send({ type: "ping" });
      later(ping, PING_MS);
    };
    const receive = (message: TerminalServerMessage): void => {
      switch (message.type) {
        case "authenticated":
          // Well before the deadline, so a slow answer still arrives in time.
          later(() => { void renew(); }, Math.max(1_000, (Date.parse(message.authExpiresAt) - now()) * 0.6));
          return;
        case "output": {
          const data = message.restart ? RESET + message.data : message.data;
          connection.recent = (message.restart ? message.data : connection.recent + message.data).slice(-RECENT_OUTPUT);
          connection.end = message.end;
          onEvent(terminalId, { kind: "output", data });
          return;
        }
        case "exit": report(terminalId, connection, { kind: "exit", exitCode: message.exitCode }); return;
        case "missing": release(connection); connections.delete(terminalId); onEvent(terminalId, { kind: "missing" }); return;
        case "pong": return;
      }
    };
    void (async () => {
      let ticket: string;
      try { ({ ticket } = await session.client.realtimeTicket()); } catch { lost(); return; }
      if (!current()) return;
      link.socket = openSocket(session.client.terminalUrl(ticket), session.hostname, {
        onOpen() {
          if (!current()) return;
          link.open = true;
          link.heardAt = now();
          link.send({ type: "open", terminalId, after: connection.end });
          if (connection.size) link.send({ type: "resize", ...connection.size });
          report(terminalId, connection, { kind: "connected" });
          later(ping, PING_MS);
        },
        onMessage(text) {
          if (!current()) return;
          let input: unknown;
          try { input = JSON.parse(text); } catch { lost(); return; }
          const message = terminalServerMessageSchema.safeParse(input);
          if (!message.success) { lost(); return; }
          link.heardAt = now();
          connection.attempts = 0;
          receive(message.data);
        },
        onClose: lost, onError() {}
      });
    })();
  };

  return {
    watch(terminalId) {
      const known = connections.get(terminalId);
      if (known) {
        // A window that has just loaded has not heard how it is doing.
        onEvent(terminalId, known.status);
        return known.recent;
      }
      const connection: TerminalConnection = { recent: "", end: 0, size: null, attempts: 0, status: { kind: "reconnecting" }, link: null, cancelRetry: null };
      connections.set(terminalId, connection);
      connect(terminalId, connection);
      return "";
    },
    input(terminalId, data) { for (const part of splitInput(data)) connections.get(terminalId)?.link?.send({ type: "input", data: part }); },
    resize(terminalId, size) {
      const connection = connections.get(terminalId);
      if (!connection) return;
      connection.size = size;
      connection.link?.send({ type: "resize", ...size });
    },
    unwatch(terminalId) {
      const connection = connections.get(terminalId);
      if (connection) { release(connection); connections.delete(terminalId); }
    },
    dispose() { for (const connection of connections.values()) release(connection); connections.clear(); }
  };
}
