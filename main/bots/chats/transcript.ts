import { isBotIntroPrompt } from "@shared/bots/intro";
import type { TimelineItem } from "@shared/types/conversation/contracts.types";
import { describeMessage } from "@shared/conversations/messageAttachments";

/**
 * Bound for chat handoffs (new tasks, continue deltas, group "since last spoke"). Session resume and `chat_history` keep
 * older context; this only needs a recent slice so cold starts stay cheap.
 */
const TRANSCRIPT_MAX_CHARS = 4_000;
type MessageItem = Extract<TimelineItem, { kind: "message" }>;

/**
 * Chat messages after `since` (the index of the last message the reader already has, or -1), newest last and bounded.
 * Anything cut from the oldest end stays reachable through the reader's `chat_history` tool, so the bound costs context, not information.
 */
export function chatTranscript(messages: readonly MessageItem[], since: number, maxChars = TRANSCRIPT_MAX_CHARS): string {
  const transcript = messages.slice(since + 1).map((item) => `[${item.role === "user" ? "User" : item.author?.name ?? "Nora"}]: ${describeMessage(item.text, item)}`).join("\n\n");
  return transcript.length > maxChars ? `[…earlier messages omitted; call chat_history to read them]\n${transcript.slice(-maxChars)}` : transcript;
}

/** The current request is input, even when it exceeds the context budget for previous messages. */
export function chatTurnTranscript(messages: readonly MessageItem[], since: number): string {
  const current = messages.map((item) => item.role).lastIndexOf("user");
  if (current <= since) return chatTranscript(messages, since);
  const request = messages[current];
  const text = request.text.trim() ? request.text : describeMessage(request.text, request);
  return [
    chatTranscript(messages.slice(0, current), since),
    `[User]: ${text}`,
    chatTranscript(messages, current)
  ].filter(Boolean).join("\n\n");
}

/** The complete, non-empty messages of a chat timeline (a message of only attachments counts), oldest first. */
export function chatMessages(items: readonly TimelineItem[]): MessageItem[] {
  return items.filter((item): item is MessageItem => item.kind === "message" && item.complete
    && !(item.role === "user" && isBotIntroPrompt(item.text))
    && !!describeMessage(item.text, item));
}
