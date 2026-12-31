import type { ConversationEvent, ConversationRun, TimelineItem } from "@shared/types/conversation/contracts.types";
import type { ConversationView } from "@shared/types/conversation/conversationView.types";

function mergeById<T extends { id: string }>(existing: readonly T[], incoming: readonly T[]): T[] {
  if (!incoming.length) return existing.slice();
  if (incoming.length === 1) {
    const [nextItem] = incoming;
    if (!nextItem) return existing.slice();
    for (let index = existing.length - 1; index >= 0; index -= 1) {
      if (existing[index]?.id === nextItem.id) {
        const copy = existing.slice();
        copy[index] = nextItem;
        return copy;
      }
    }
    return [...existing, nextItem];
  }
  const values = new Map(existing.map((item) => [item.id, item]));
  for (const item of incoming) values.set(item.id, item);
  return [...values.values()];
}

/** Pure event reducer shared by every client of the conversation gateway (desktop window, remote web app). */
export function mergeTimeline(older: readonly TimelineItem[], newer: readonly TimelineItem[]): TimelineItem[] {
  return mergeById(older, newer);
}

/** Preserve turn creation order when late metadata or reviews update an earlier turn. */
export function mergeRunHistory(earlier: readonly ConversationRun[], later: readonly ConversationRun[]): ConversationRun[] {
  return mergeById(earlier, later);
}

const settledRunStates: ReadonlySet<ConversationRun["state"]> = new Set(["completed", "failed", "interrupted"]);

/** Applies one upsert event; events for other conversations or at/below the view's cursor are ignored, so replays are idempotent. */
export function applyConversationEvent(view: ConversationView, event: ConversationEvent): ConversationView {
  if (event.conversationId !== view.header.conversation.id || event.cursor <= view.header.cursor) return view;
  const header = { ...view.header, cursor: event.cursor };
  const payload = event.payload;
  switch (payload.kind) {
    case "conversation": header.conversation = payload.conversation; break;
    case "item": return { ...view, header, items: mergeTimeline(view.items, [payload.item]) };
    case "run": {
      const run = payload.run;
      view = { ...view, runHistory: { ...view.runHistory, runs: mergeRunHistory(view.runHistory.runs, [run]) } };
      header.activeRuns = header.activeRuns.filter((entry) => entry.id !== run.id);
      // An edited message keeps its place in the queue.
      header.queuedRuns = run.state === "queued" ? mergeById(header.queuedRuns, [run]) : header.queuedRuns.filter((entry) => entry.id !== run.id);
      if (run.state === "queued") break;
      if (!settledRunStates.has(run.state)) header.activeRuns.push(run);
      break;
    }
    case "remove-run":
      header.queuedRuns = header.queuedRuns.filter((entry) => entry.id !== payload.runId);
      view = { ...view, runHistory: { ...view.runHistory, runs: view.runHistory.runs.filter((entry) => entry.id !== payload.runId) } };
      break;
    case "request": {
      const request = payload.request;
      if (request.status !== "pending" && request.status !== "responding") {
        header.pendingRequests = header.pendingRequests.filter((entry) => entry.id !== request.id);
      } else if (header.pendingRequests.some((entry) => entry.id === request.id)) {
        // Keep the visible request in place until its response has been delivered.
        header.pendingRequests = header.pendingRequests.map((entry) => entry.id === request.id ? request : entry);
      } else {
        header.pendingRequests = [...header.pendingRequests, request];
      }
      break;
    }
    case "background-tasks":
      header.backgroundTasks = payload.tasks;
      break;
  }
  return { ...view, header };
}
