import { ExecutionCommandError } from "@main/execution/errors";
import type { RemoteInbox, RemoteInboxOptions } from "@main/types/remote-runtimes/inbox.types";
import { capabilityGate } from "@shared/remote-access/client/runtimeCompatibility";
import type { InboxSnapshot } from "@shared/types/inbox/inbox.types";
import type { RuntimeCapability, RuntimeInfo } from "@shared/types/remote-access/runtimeApi.types";
import { inboxFromHost } from "./environment";
import { describeMismatch, toExecutionError } from "./failures";

/** Long enough for the other computer to rebuild its inbox after the event that changed it. */
const SETTLE_MS = 250;
/** A busy thread reports many changes; reads are spaced to stay well inside the other computer's request limit. */
const MIN_INTERVAL_MS = 1_500;
/** Marks made on the other computer, and changes to its workflows and connectors, are not announced to clients. */
const RECHECK_MS = 60_000;

/** Follows another computer's inbox: read on each connection, after anything there changes, and once a minute. */
export function createRemoteInbox({ name, session, schedule, now, onChanged }: RemoteInboxOptions): RemoteInbox {
  const { runtimeId, client } = session;
  let snapshot: InboxSnapshot | null = null;
  let info: RuntimeInfo | null = null;
  let cancelTimer: (() => void) | null = null;
  let due = Infinity;
  let lastStarted = -Infinity;
  /** Reads and changes are numbered as they are sent. An answer older than the one shown, or sent before a change, is dropped. */
  let sent = 0;
  let shown = 0;
  let changed = 0;
  let live = false;
  let disposed = false;

  const supports = (capability: RuntimeCapability): boolean => !!info && describeMismatch(name(), info) === null && capabilityGate(info, capability).enabled;
  const accept = (order: number, next: InboxSnapshot): void => {
    if (disposed || order < shown || order < changed) return;
    shown = order;
    snapshot = inboxFromHost(runtimeId, next);
    onChanged();
  };
  const readIn = (delayMs: number): void => {
    if (disposed) return;
    const at = Math.max(now() + delayMs, lastStarted + MIN_INTERVAL_MS);
    if (at >= due) return;
    cancelTimer?.();
    due = at;
    cancelTimer = schedule(() => { cancelTimer = null; due = Infinity; void load(); }, at - now());
  };
  const load = async (): Promise<void> => {
    if (session.getSnapshot().info.status === "ready" && supports("inbox.read")) {
      const order = ++sent;
      lastStarted = now();
      try { accept(order, await client.inbox()); }
      catch { /* The last known inbox stays; the next check, or reconnecting, reads it again. */ }
    }
    readIn(RECHECK_MS);
  };

  const connectionChanged = (): void => {
    const { info: loaded, connection } = session.getSnapshot();
    const wasLive = live;
    live = connection.kind === "live";
    if (loaded.status !== "ready" || loaded.refreshing) return;
    // A dropped connection can come back without its info being loaded again.
    if (loaded.value === info && (wasLive || !live)) return;
    info = loaded.value;
    // Something that changed just before connecting is not streamed, so it must be in this read.
    readIn(SETTLE_MS);
  };
  const stops = [
    session.subscribe(connectionChanged),
    session.onEvents((events) => { if (events.some((event) => event.payload.kind !== "item")) readIn(SETTLE_MS); }),
    session.onReset(async () => { readIn(SETTLE_MS); })
  ];
  connectionChanged();

  return {
    snapshot: () => snapshot,
    async execute(command) {
      if (disposed) throw new ExecutionCommandError("environment", `${name()} is no longer connected.`);
      if (!supports("inbox.update")) throw new ExecutionCommandError("unavailable", `Inbox changes can't be made on ${name()} right now.`);
      const order = changed = ++sent;
      try { accept(order, await client.updateInbox(command)); }
      catch (error) {
        // The read this change overtook may have been dropped.
        readIn(0);
        throw toExecutionError(name(), error);
      }
    },
    dispose() {
      disposed = true;
      cancelTimer?.();
      for (const stop of stops) stop();
    }
  };
}
