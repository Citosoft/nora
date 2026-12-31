import type { InboxCommand, InboxSnapshot } from "@shared/types/inbox/inbox.types";
import type { ScheduleTimer } from "@shared/types/remote-access/client/realtime.types";
import type { RuntimeSession } from "@shared/types/remote-access/client/runtimeSession.types";

/** Another computer's inbox, kept as last read while it cannot be reached. */
export interface RemoteInbox {
  /** Null until it has been read once. */
  snapshot(): InboxSnapshot | null;
  /** Makes a change there; rejects with a message for the user. */
  execute(command: InboxCommand): Promise<void>;
  dispose(): void;
}
export interface RemoteInboxOptions {
  /** Shown in errors, so the user knows which computer a problem is on. */
  name(): string;
  session: RuntimeSession;
  schedule: ScheduleTimer;
  now(): number;
  onChanged(): void;
}
