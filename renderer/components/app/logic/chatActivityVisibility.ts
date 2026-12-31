import type { ChatActivityClearScope, ChatActivityEvent, ChatActivityPartition } from "@/components/app/types/chatActivity.types";

const DAY_MS = 24 * 60 * 60 * 1000;

/** A wait reports what a thread needs from the user right now, so neither its age nor a clear may drop it. */
const outstanding = (event: ChatActivityEvent): boolean => event.kind === "waiting";

/** Drops entries up to the time the chat's activity was last cleared through. */
export function withoutClearedActivity(events: readonly ChatActivityEvent[], clearedThrough: string | undefined): readonly ChatActivityEvent[] {
  if (!clearedThrough) return events;
  const cutoff = Date.parse(clearedThrough);
  return events.filter((event) => outstanding(event) || Date.parse(event.createdAt) > cutoff);
}

export function partitionActivity(events: readonly ChatActivityEvent[], hideAfterDays: number | null, now: number): ChatActivityPartition {
  const cutoff = hideAfterDays === null ? -Infinity : now - hideAfterDays * DAY_MS;
  const partition: ChatActivityPartition = { recent: [], hidden: [] };
  for (const event of events) (outstanding(event) || Date.parse(event.createdAt) >= cutoff ? partition.recent : partition.hidden).push(event);
  return partition;
}

/** Null when there is nothing a clear would remove. Hidden entries count too. */
export function activityClearScope(events: readonly ChatActivityEvent[]): ChatActivityClearScope | null {
  const times = events.filter((event) => !outstanding(event)).map((event) => Date.parse(event.createdAt));
  if (!times.length) return null;
  const at = (time: number): string => new Date(time).toISOString();
  return { count: times.length, oldest: at(Math.min(...times)), newest: at(Math.max(...times)) };
}
