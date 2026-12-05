import type { ComposerAttachment } from "@shared/types/agentInput.types";
import type { ThreadReference } from "./references.types";

export interface MessageAttachments {
  attachments?: ComposerAttachment[];
  threadReferences?: ThreadReference[];
}

/** What the user sent in one message: their words (possibly empty) plus anything attached. */
export interface UserMessageInput extends MessageAttachments {
  instruction: string;
}
