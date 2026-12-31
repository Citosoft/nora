import type { RuntimeInfo } from "@shared/types/remote-access/runtimeApi.types";
import type { RealtimeConnection } from "@shared/types/remote-access/client/realtime.types";
import type { RuntimeSession, RuntimeSessionDeps, RuntimeSessionSnapshot, SessionEventsListener, SessionResetListener } from "@shared/types/remote-access/client/runtimeSession.types";
import { RemoteRequestError, errorMessage } from "@shared/remote-access/client/remoteRequestError";
import { backoffDelay } from "@shared/remote-access/client/backoff";
import { capabilityGate, evaluateCompatibility } from "@shared/remote-access/client/runtimeCompatibility";

const replayUnavailable = (): RemoteRequestError =>
  new RemoteRequestError("runtime", { kind: "api", status: 410, code: "cursor-unavailable", message: "Event replay is not supported by this runtime." });

const retryBaseMs = 2_000;
const retryMaxMs = 30_000;

/** Failures that trying again can't fix: the account was refused, or nobody is signed in. */
function needsUser(error: unknown): boolean {
  return error instanceof RemoteRequestError && (error.failure.kind === "signed-out" || error.code === "forbidden");
}

/**
 * Owns the connection to one runtime: loads `/v1/runtime/info` (the capability handshake), then keeps a realtime stream
 * open when the runtime supports it and fans events out to the screens that show this runtime.
 */
export function createRuntimeSession(deps: RuntimeSessionDeps): RuntimeSession {
  let snapshot: RuntimeSessionSnapshot = { info: { status: "loading" }, compatibility: null, connection: { kind: "idle" }, infoRetry: "none", liveUpdates: false };
  const listeners = new Set<() => void>();
  const eventListeners = new Set<SessionEventsListener>();
  const resetListeners = new Set<SessionResetListener>();
  let connection: RealtimeConnection | null = null;
  let started = false;
  let disposed = false;
  let loadToken = 0;
  let failures = 0;
  let cancelRetry: (() => void) | null = null;

  const update = (patch: Partial<RuntimeSessionSnapshot>): void => {
    snapshot = { ...snapshot, ...patch };
    for (const listener of listeners) listener();
  };

  const loadInfo = async (): Promise<RuntimeInfo> => {
    const info = await deps.client.info();
    deps.onConnected(deps.now());
    return info;
  };

  const reloadAll = async (): Promise<number> => {
    const info = await loadInfo();
    update({ info: { status: "ready", value: info, refreshing: false } });
    await Promise.all([...resetListeners].map((listener) => listener()));
    return info.cursor;
  };

  const connect = async (): Promise<void> => {
    const token = ++loadToken;
    cancelRetry?.();
    cancelRetry = null;
    const previous = snapshot.info;
    const stale = previous.status === "ready" ? previous.value : previous.status === "error" ? previous.stale : null;
    // A known failure stays on screen while it is retried, so the notice doesn't blink away and back.
    update({ infoRetry: "running", info: previous.status === "error" ? previous : stale ? { status: "ready", value: stale, refreshing: true } : { status: "loading" } });
    let info: RuntimeInfo;
    try {
      info = await loadInfo();
    } catch (error) {
      if (token !== loadToken || disposed) return;
      const retries = !needsUser(error);
      update({ infoRetry: retries ? "scheduled" : "none", info: { status: "error", message: errorMessage(error), stale } });
      if (retries) cancelRetry = deps.schedule(() => void connect(), backoffDelay(failures++, retryBaseMs, retryMaxMs, Math.random));
      return;
    }
    if (token !== loadToken || disposed) return;
    failures = 0;
    const compatibility = evaluateCompatibility(info);
    const liveUpdates = compatibility.compatible && capabilityGate(info, "realtime").enabled;
    update({ info: { status: "ready", value: info, refreshing: false }, infoRetry: "none", compatibility, liveUpdates });
    connection?.stop();
    connection = null;
    if (!liveUpdates) return;
    const replay = capabilityGate(info, "events.replay").enabled;
    connection = deps.createConnection({
      requestTicket: () => deps.client.realtimeTicket(),
      fetchEvents: (after, limit) => replay ? deps.client.events({ after, limit }) : Promise.reject(replayUnavailable()),
      socketUrl: (ticket) => deps.client.realtimeUrl(ticket)
    }, {
      onEvents: (events) => {
        for (const listener of eventListeners) listener(events);
      },
      onStatus: (status) => {
        if (status.kind === "live") deps.onConnected(deps.now());
        update({ connection: status });
      },
      onReset: reloadAll
    });
    connection.start(info.cursor);
  };

  return {
    runtimeId: deps.runtimeId,
    hostname: deps.hostname,
    client: deps.client,
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    onEvents(listener) {
      eventListeners.add(listener);
      return () => {
        eventListeners.delete(listener);
      };
    },
    onReset(listener) {
      resetListeners.add(listener);
      return () => {
        resetListeners.delete(listener);
      };
    },
    start() {
      if (started || disposed) return;
      started = true;
      void connect();
    },
    retry() {
      if (disposed) return;
      started = true;
      void connect();
    },
    resume() {
      if (disposed || !started) return;
      if (snapshot.info.status === "error") void connect();
      else connection?.resume();
    },
    dispose() {
      disposed = true;
      loadToken += 1;
      cancelRetry?.();
      connection?.stop();
      connection = null;
      listeners.clear();
      eventListeners.clear();
      resetListeners.clear();
    }
  };
}
