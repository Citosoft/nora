import type { z } from "zod";
import type { inboxOpenSchema, inboxReplySchema, inboxRequestSchema } from "@shared/inbox/gateway";
import type { ComputerInbox } from "@shared/types/inbox/computers.types";
import type { InboxCommand, InboxSnapshot } from "@shared/types/inbox/inbox.types";

export type InboxRequest = z.infer<typeof inboxRequestSchema>;
export type InboxReply = z.infer<typeof inboxReplySchema>;
export type InboxOpen = z.infer<typeof inboxOpenSchema>;
export interface InboxBridge {
  list(): Promise<InboxSnapshot>;
  /** Applies a mark and returns the snapshot it produced; rejects with a user-meaningful message. */
  execute(command: InboxCommand): Promise<InboxSnapshot>;
  onChanged(listener: (snapshot: InboxSnapshot) => void): () => void;
  /** Fires when the user clicks an inbox notification. */
  onOpen(listener: (message: InboxOpen) => void): () => void;
  /** The inboxes of the account's other computers, and changes made to them; rejects with a user-meaningful message. */
  listComputers(): Promise<ComputerInbox[]>;
  executeOnComputer(runtimeId: string, command: InboxCommand): Promise<ComputerInbox[]>;
  onComputersChanged(listener: (inboxes: ComputerInbox[]) => void): () => void;
}
