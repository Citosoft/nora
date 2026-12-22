import type { ConversationSummary } from "@shared/types/conversation/queries.types";
import type { ChatSection, ChatSectionId } from "@/types/conversationState.types";
import { deriveExecutionState } from "./executionState";

const dayMs = 24 * 60 * 60 * 1000;
const titles: Record<ChatSectionId, string> = {
  "needs-you": "Needs you", running: "Running", today: "Today", yesterday: "Yesterday", week: "Previous 7 days", earlier: "Earlier"
};
const order: readonly ChatSectionId[] = ["needs-you", "running", "today", "yesterday", "week", "earlier"];

function sectionOf(summary: ConversationSummary, startOfToday: number): ChatSectionId {
  const { kind } = deriveExecutionState(summary);
  if (kind === "needs-approval" || kind === "needs-input") return "needs-you";
  if (kind === "working" || kind === "queued") return "running";
  const updated = Date.parse(summary.conversation.updatedAt);
  if (updated >= startOfToday) return "today";
  if (updated >= startOfToday - dayMs) return "yesterday";
  return updated >= startOfToday - 7 * dayMs ? "week" : "earlier";
}

/** Work is running, waiting on an answer or queued. */
export function isUnfinished(summary: ConversationSummary): boolean {
  const { kind } = deriveExecutionState(summary);
  return kind === "needs-approval" || kind === "needs-input" || kind === "working" || kind === "queued";
}

/** The chat list's groups: what needs you, what is running, then the rest by the day of the last activity. */
export function chatSections(summaries: readonly ConversationSummary[], now: Date): ChatSection[] {
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const groups = new Map<ChatSectionId, ConversationSummary[]>();
  for (const summary of summaries) {
    const id = sectionOf(summary, startOfToday);
    groups.set(id, [...(groups.get(id) ?? []), summary]);
  }
  return order.flatMap((id) => {
    const items = groups.get(id);
    return items ? [{ id, title: titles[id], items }] : [];
  });
}

/** Chats to pick up from the new-chat screen: waiting ones first, then running, then the latest. Bot chats live under Bots. */
export function resumableChats(summaries: readonly ConversationSummary[], now: Date, limit: number): ConversationSummary[] {
  return chatSections(summaries.filter(({ conversation }) => !conversation.direct), now).flatMap(({ items }) => items).slice(0, limit);
}

/** Approvals and questions waiting across these chats. */
export const waitingRequestCount = (summaries: readonly ConversationSummary[]): number => summaries.reduce((sum, { pendingRequestCount }) => sum + pendingRequestCount, 0);
