import { hasMessageContent, pickMessageAttachments } from "@shared/conversations/messageAttachments";
import type { ConversationCommand, ConversationRun } from "@shared/types/conversation/contracts.types";

/** Whether a failed run was a message that can be sent again; a compaction, for example, is not. */
export function canRetryRun(run: ConversationRun | null | undefined): run is ConversationRun {
  return run?.state === "failed" && !run.action && hasMessageContent(run);
}

/**
 * The commands that send a failed run's message again. A failure pauses the queue, so with messages waiting the retry
 * joins the end and must then be moved to the front, which also lets the queue carry on after it.
 */
export function retryCommands(run: ConversationRun, hasQueued: boolean, nextId: () => string): ConversationCommand[] {
  const runId = nextId();
  const submit: ConversationCommand = { kind: "submit", commandId: nextId(), conversationId: run.conversationId, runId, instruction: run.instruction,
    ...pickMessageAttachments(run), ...(run.workspaceId ? { workspaceId: run.workspaceId } : {}),
    ...(run.chatText ? { chatText: run.chatText } : {}), ...(run.budget ? { budget: run.budget } : {}) };
  return hasQueued ? [submit, { kind: "force-steer-queued", commandId: nextId(), conversationId: run.conversationId, runId }] : [submit];
}
