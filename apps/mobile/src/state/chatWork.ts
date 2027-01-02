import { chatActivityLabel } from "@shared/conversations/chatActivity";
import type { ConversationSummary } from "@shared/types/conversation/queries.types";
import type { ConversationView } from "@shared/types/conversation/conversationView.types";
import type { TurnStatus } from "@/types/conversationState.types";
import { stoppableRun } from "./chatState";
import { deriveExecutionState } from "./executionState";
import { conversationTurnStatus } from "./turnStatus";

/** The most recently active thread that is working for a chat, however deeply it was delegated. */
export function workingThread(summaries: readonly ConversationSummary[], chatId: string): ConversationSummary | null {
  const parents = new Map(summaries.map(({ conversation }) => [conversation.id, conversation.parentId]));
  const belongs = (id: string): boolean => {
    const seen = new Set<string>();
    for (let parent = parents.get(id); parent && !seen.has(parent); parent = parents.get(parent)) {
      if (parent === chatId) return true;
      seen.add(parent);
    }
    return false;
  };
  const working = summaries.filter((summary) => ["working", "needs-approval", "needs-input"].includes(deriveExecutionState(summary).kind)
    && belongs(summary.conversation.id));
  return working.sort((left, right) => Date.parse(right.conversation.updatedAt) - Date.parse(left.conversation.updatedAt))[0] ?? null;
}

/** A short line about a task the bot has not described itself. */
export const workingOn = (thread: ConversationSummary): string => `Working on “${thread.conversation.title}”…`;

/** What a bot's chat says while its turn runs: the bot's own words, then its current step, then the task's name. */
export function chatTurnStatus(chat: ConversationView, thread: ConversationSummary | null, work: ConversationView | null): TurnStatus {
  const status = conversationTurnStatus(chat);
  if (stoppableRun(chat)?.state !== "running" || !thread) return status;
  const { kind, label } = deriveExecutionState(thread);
  if (kind !== "working") return { activity: null, label };
  const described = work ? chatActivityLabel(stoppableRun(work) ?? undefined, work.items) : null;
  return { activity: status.activity ?? { kind: "working", label: "Working…" }, label: described ?? workingOn(thread) };
}
