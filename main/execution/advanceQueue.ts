import type { ConversationState } from "@main/types/execution/store.types";
import type { Decision } from "@main/types/execution/decisions.types";
import { isActiveRun } from "@shared/conversations/runActivity";
import { orderQueue } from "@shared/conversations/queueOrder";
import { pickMessageAttachments } from "@shared/conversations/messageAttachments";

/**
 * Starts the next queued run when nothing in the conversation is running, paused or actively steering: an
 * explicitly prioritized run first (e.g. force-steered), then a background task's report, otherwise the first in the queue.
 * Unconfirmed steering items never auto-run, but do not block other clean queued instructions.
 */
export function advanceQueue(state: ConversationState | null, now: string, decision: Decision, add: (payload: Decision["events"][number]) => void): void {
  if (!state || state.conversation.queuePaused || state.runs.some(isActiveRun) || state.runs.some((entry) => entry.steering === "pending")) return;
  const queued = state.runs.filter((entry) => entry.state === "queued" && !entry.steering);
  const priority = state.conversation.priorityRunId
    ? queued.find((entry) => entry.id === state.conversation.priorityRunId)
    : undefined;
  const next = orderQueue(queued, state.conversation.priorityRunId).at(0);
  if (state.conversation.priorityRunId && (!next || priority || !queued.some((entry) => entry.id === state.conversation.priorityRunId))) {
    add({ kind: "conversation", conversation: { ...state.conversation, priorityRunId: undefined, updatedAt: now } });
  }
  if (!next) return;
  add({ kind: "run", run: { ...next, state: "starting", startedAt: now, updatedAt: now } });
  const instructionId = JSON.stringify([next.id, "instruction"]);
  add({ kind: "item", item: next.action
    ? { id: instructionId, runId: next.id, createdAt: now, kind: "milestone", text: next.instruction }
    : { id: instructionId, runId: next.id, createdAt: now, kind: "message", role: "user", text: next.instruction, complete: true,
      ...(next.chatText ? { chatText: next.chatText } : {}), ...pickMessageAttachments(next) } });
  decision.effects.push({ id: JSON.stringify([next.attemptId, "start"]), conversationId: next.conversationId,
    runId: next.id, attemptId: next.attemptId, status: "pending", action: { kind: "start" } });
}
