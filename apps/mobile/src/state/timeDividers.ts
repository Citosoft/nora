import type { TimelineEntry } from "@/types/conversationState.types";
import { timelineEntryKey } from "./timelineEntries";

/** A quiet spell this long starts a new stretch of the chat. */
const PAUSE_MS = 60 * 60_000;

const startedAt = (entry: TimelineEntry): string | undefined => "items" in entry ? entry.items[0]?.createdAt : entry.kind === "time" ? entry.at : entry.item.createdAt;

/** Marks when each stretch of a chat began, as a messaging app does, instead of stamping every message. */
export function withTimeDividers(entries: readonly TimelineEntry[]): TimelineEntry[] {
  const divided: TimelineEntry[] = [];
  let previous = Number.NEGATIVE_INFINITY;
  for (const entry of entries) {
    const at = startedAt(entry);
    const time = at ? Date.parse(at) : Number.NaN;
    if (at && !Number.isNaN(time)) {
      if (time - previous >= PAUSE_MS) divided.push({ kind: "time", at, before: timelineEntryKey(entry) });
      previous = Math.max(previous, time);
    }
    divided.push(entry);
  }
  return divided;
}
