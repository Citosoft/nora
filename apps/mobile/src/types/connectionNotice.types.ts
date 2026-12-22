import type { StatusTone } from "./conversationState.types";

/** `reconnecting` recovers by itself; `offline` is retried too, but nothing on the computer can be used meanwhile. */
export type ConnectionHealth = "connecting" | "online" | "reconnecting" | "offline";

export interface ConnectionNotice {
  tone: StatusTone;
  title: string;
  message: string | null;
  /** `retry` reloads runtime info and reconnects; `reconnect` skips the backoff wait. */
  action: "retry" | "reconnect" | null;
  /** An attempt is under way right now. */
  busy: boolean;
}
