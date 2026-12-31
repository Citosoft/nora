import type { ConversationEvent } from "@shared/types/conversation/contracts.types";
import type { RuntimeSession, RuntimeSessionSnapshot } from "@shared/types/remote-access/client/runtimeSession.types";

export type RuntimeSessionLookup =
  | { status: "loading" }
  | { status: "not-found"; message: string }
  | { status: "ready"; session: RuntimeSession; snapshot: RuntimeSessionSnapshot; name: string };

/** A resolved runtime as screens receive it. */
export interface ConnectedRuntime {
  session: RuntimeSession;
  snapshot: RuntimeSessionSnapshot;
  name: string;
}

export interface SessionResourceOptions {
  /** Changing the key reloads from scratch (e.g. a different project filter). */
  key: string;
  /** Which realtime events make the resource stale; matching bursts are debounced into one reload. */
  isAffectedBy: (events: readonly ConversationEvent[]) => boolean;
  debounceMs?: number;
}
