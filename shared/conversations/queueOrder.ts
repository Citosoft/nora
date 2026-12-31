import type { ConversationRun } from "@shared/types/conversation/contracts.types";

type QueueEntry = Pick<ConversationRun, "id" | "action" | "steering">;

/** The order queued runs start in: an explicitly promoted run, then background tasks' reports, then the queue's own order. */
export function orderQueue<T extends QueueEntry>(queued: readonly T[], priorityRunId?: string | null): T[] {
  const rank = (run: T): number => run.id === priorityRunId ? 0 : run.action === "background-task" ? 1 : 2;
  return [...queued].sort((left, right) => rank(left) - rank(right));
}

/** Runs whose place is already decided, or whose delivery is in doubt, stay where they are. */
export function canMoveQueuedRun(run: QueueEntry, priorityRunId?: string | null): boolean {
  return !run.steering && run.action !== "background-task" && run.id !== priorityRunId;
}

/** Places a run before another, or last when `beforeRunId` is null. */
export function moveQueuedRun<T extends QueueEntry>(queued: readonly T[], runId: string, beforeRunId: string | null): T[] {
  const moved = queued.find((run) => run.id === runId);
  if (!moved || beforeRunId === runId) return [...queued];
  const rest = queued.filter((run) => run.id !== runId);
  const index = beforeRunId === null ? rest.length : rest.findIndex((run) => run.id === beforeRunId);
  return index < 0 ? [...queued] : [...rest.slice(0, index), moved, ...rest.slice(index)];
}
