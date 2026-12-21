import { orgEventsPath } from "@shared/org-server/actions";
import { ORG_EVENTS_PING, ORG_EVENTS_PONG, orgServerEventSchema } from "@shared/org-server/events";
import type { OrgEventSocket, OrgEventStream, OrgEventStreamOptions } from "@main/types/org-server/orgServer.types";

export const ORG_EVENTS_TIMING = Object.freeze({
  /** How often an idle socket is pinged; a ping still unanswered at the next one means the socket is dead. */
  pingIntervalMs: 30_000,
  reconnectBaseMs: 1_000,
  reconnectMaxMs: 60_000
});

/** Close codes the socket adapter reports when the server refuses the upgrade. */
export const ORG_EVENTS_CLOSE = Object.freeze({ unauthenticated: 4401, forbidden: 4403, notFound: 4404 });

const eventsUrl = (origin: string, orgId: string): string => {
  const url = new URL(orgEventsPath(orgId), origin);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  return url.toString();
};

/**
 * Keeps one org's live events flowing: reconnects with jittered backoff, pings so dead connections are noticed, and
 * stops for good when the member is removed or the server refuses the org. Callers catch up on missed activity from
 * the `hello` event's `latestSeq`.
 */
export function startOrgEventStream(options: OrgEventStreamOptions): OrgEventStream {
  let stopped = false;
  let socket: OrgEventSocket | null = null;
  let timer: { cancel(): void } | null = null;
  let attempt = 0;
  let awaitingPong = false;

  const report = (error: unknown): void => { try { options.onError?.(error); } catch { /* Reporting must not throw. */ } };
  const schedule = (callback: () => void, delayMs: number): void => { timer?.cancel(); timer = options.scheduler.setTimeout(callback, delayMs); };

  const stop = (): void => {
    stopped = true;
    timer?.cancel(); timer = null;
    const current = socket; socket = null;
    current?.close();
  };

  const reconnect = (): void => {
    if (stopped) return;
    const ceiling = Math.min(ORG_EVENTS_TIMING.reconnectMaxMs, ORG_EVENTS_TIMING.reconnectBaseMs * 2 ** attempt);
    attempt += 1;
    schedule(() => void connect(), Math.round(ceiling * (0.5 + options.random() / 2)));
  };

  const keepAlive = (current: OrgEventSocket): void => {
    schedule(() => {
      if (socket !== current) return;
      if (awaitingPong) { current.close(); return; }
      awaitingPong = true;
      current.send(ORG_EVENTS_PING);
      keepAlive(current);
    }, ORG_EVENTS_TIMING.pingIntervalMs);
  };

  const connect = async (): Promise<void> => {
    let token: string;
    try { token = await options.tokens.token(options.origin, AbortSignal.timeout(ORG_EVENTS_TIMING.reconnectMaxMs)); }
    catch (error) { report(error); reconnect(); return; }
    if (stopped) return;
    awaitingPong = false;
    const current: OrgEventSocket = options.open(eventsUrl(options.origin, options.orgId), token, {
      onOpen: () => { if (socket === current) keepAlive(current); },
      onMessage: (text) => {
        if (socket !== current) return;
        awaitingPong = false;
        if (text === ORG_EVENTS_PONG) return;
        let input: unknown;
        try { input = JSON.parse(text); } catch { return; }
        const event = orgServerEventSchema.safeParse(input);
        if (!event.success) return;
        if (event.data.type === "hello") attempt = 0;
        options.onEvent(event.data);
        if (event.data.type === "removed") { stop(); options.onEnded(); }
      },
      onClose: (code) => {
        if (socket !== current) return;
        socket = null;
        if (code === ORG_EVENTS_CLOSE.unauthenticated) options.tokens.invalidate(options.origin, token);
        if (code === ORG_EVENTS_CLOSE.forbidden || code === ORG_EVENTS_CLOSE.notFound) { stop(); options.onEnded(); return; }
        reconnect();
      }
    });
    socket = current;
  };

  void connect();
  return { close: stop };
}
