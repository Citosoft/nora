import { chatActivitySchema } from "@shared/nora-tools/chatActivity";
import { isNoraToolCall } from "@shared/nora-tools/toolCalls";
import type { ConversationRun, TimelineItem } from "@shared/types/conversation/contracts.types";
import { turnActivity } from "./turnActivity";

/** What a bot says it is doing in its work thread, or what its current step shows; null when neither says anything useful. */
export function chatActivityLabel(run: ConversationRun | undefined, items: readonly TimelineItem[]): string | null {
  if (!run) return null;
  let latest: TimelineItem | null = null;
  let running: TimelineItem | null = null;
  for (let index = items.length - 1; index >= 0; index--) {
    const item = items[index];
    if (!item || item.runId !== run.id) continue;
    latest ??= item;
    if (item.kind !== "tool") continue;
    if (isNoraToolCall("report_activity", item.label, item.details?.detail)) {
      if (item.state === "running") continue;
      if (item.state !== "completed" || run.state !== "running") break;
      const phrase = chatActivitySchema.safeParse(item.output);
      if (phrase.success) return `${phrase.data}…`;
      break;
    }
    // A parallel call can still be running after a newer one finishes.
    if (item.state === "running") running ??= item;
  }
  const activity = turnActivity(run, running ?? latest);
  if (!activity || activity.kind === "waiting" || activity.kind === "connecting") return null;
  return activity.label;
}
