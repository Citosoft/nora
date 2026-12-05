import { z } from "zod";
import { COMPOSER_ATTACHMENT_MAX_COUNT, composerAttachmentSchema } from "@shared/composerAttachments";
import { THREAD_REFERENCE_LIMIT, threadReferenceSchema } from "./references";
import type { MessageAttachments, UserMessageInput } from "@shared/types/conversation/messageAttachments.types";

/** Files and referenced chats sent with a user message, kept beside its text rather than written into it. */
export const messageAttachmentsShape = {
  attachments: z.array(composerAttachmentSchema).min(1).max(COMPOSER_ATTACHMENT_MAX_COUNT).optional(),
  threadReferences: z.array(threadReferenceSchema).min(1).max(THREAD_REFERENCE_LIMIT).optional()
};

export function hasMessageAttachments(message: MessageAttachments): boolean {
  return !!message.attachments?.length || !!message.threadReferences?.length;
}

/** A message may be only files or references, but never empty. */
export function hasMessageContent(message: UserMessageInput): boolean {
  return !!message.instruction.trim() || hasMessageAttachments(message);
}

/** Copies only the attachment fields that are set, so optional fields stay absent in strict payloads. */
export function pickMessageAttachments(message: MessageAttachments): MessageAttachments {
  return { ...(message.attachments?.length ? { attachments: message.attachments } : {}),
    ...(message.threadReferences?.length ? { threadReferences: message.threadReferences } : {}) };
}

/** One line for labels, titles and routing: the user's words, or what they attached when they wrote nothing. */
export function describeMessage(text: string, message: MessageAttachments): string {
  const words = text.trim();
  if (words) return words;
  const names = [...(message.attachments ?? []).map((file) => file.name), ...(message.threadReferences ?? []).map((reference) => reference.title)];
  return names.length ? `Attached ${names.join(", ")}` : "";
}
