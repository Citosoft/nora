import type { ConnectionHealth } from "@/types/connectionNotice.types";
import type { StatusTone } from "@/types/conversationState.types";
import type { LoadState } from "@shared/types/remote-access/client/loadState.types";
import type { RuntimeReachability } from "@shared/types/remote-access/client/reachability.types";
import type { RuntimeSession, RuntimeSessionSnapshot } from "@shared/types/remote-access/client/runtimeSession.types";

/** Phones lose sockets for a second all the time, so a problem is only shown once the first reconnect has failed too. */
const QUIET_ATTEMPTS = 1;

/** Whether the computer can be used right now, as the user should see it. */
export function connectionHealth({ info, connection }: RuntimeSessionSnapshot): ConnectionHealth {
  if (info.status === "error") return "offline";
  if (info.status === "loading") return "connecting";
  if (connection.kind === "stopped" && connection.reason !== "stopped") return "offline";
  if (connection.kind === "waiting" || connection.kind === "connecting") return connection.attempt > QUIET_ATTEMPTS ? "reconnecting" : "online";
  return "online";
}

const tones: Record<ConnectionHealth, StatusTone> = { online: "success", connecting: "neutral", reconnecting: "attention", offline: "danger" };
export const connectionTone = (snapshot: RuntimeSessionSnapshot): StatusTone => tones[connectionHealth(snapshot)];

/** The connection is down but being retried by itself, so whatever needs it will load without the user doing anything. */
export function isReconnecting({ info, connection, infoRetry }: RuntimeSessionSnapshot): boolean {
  return info.status === "error" ? infoRetry !== "none" : connection.kind === "waiting" || connection.kind === "connecting";
}

/**
 * What a screen shows after a request failed. While the connection notice already explains the problem, loaded content stays
 * as it was (an errored view would also stop applying live events) and content still to come keeps waiting.
 */
export function stateAfterFailure<T>(previous: LoadState<T>, snapshot: RuntimeSessionSnapshot, message: string): LoadState<T> {
  const recovering = isReconnecting(snapshot);
  if (previous.status === "ready" && (recovering || connectionHealth(snapshot) === "offline")) return { ...previous, refreshing: false };
  if (previous.status === "loading" && recovering) return previous;
  return { status: "error", message, stale: previous.status === "ready" ? previous.value : previous.status === "error" ? previous.stale : null };
}

function isUsable({ info, connection, liveUpdates }: RuntimeSessionSnapshot): boolean {
  return info.status === "ready" && (!liveUpdates || connection.kind === "live");
}

/** Calls back each time the connection returns after having been down, so what failed meanwhile can be loaded again. */
export function onReconnected(session: RuntimeSession, listener: () => void): () => void {
  let usable = isUsable(session.getSnapshot());
  return session.subscribe(() => {
    const next = isUsable(session.getSnapshot());
    const returned = next && !usable;
    usable = next;
    if (returned) listener();
  });
}

/** A probe's answer, corrected by what the open connection has learned since. */
export function currentReachability(probed: RuntimeReachability, health: ConnectionHealth, checkedAt: string): RuntimeReachability {
  if (probed.status !== "online" || health === "online" || health === "connecting") return probed;
  return { status: "offline", reason: "unreachable", checkedAt };
}
