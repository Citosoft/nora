import type { ScheduledItem } from "@main/types/scheduling/item.types";

/** Epoch ms the item is due, or null when it is inactive or has nothing pending. */
export function dueAtMs(item: Pick<ScheduledItem, "active" | "nextRunAt">): number | null {
  if (!item.active || !item.nextRunAt) return null;
  const at = Date.parse(item.nextRunAt);
  return Number.isFinite(at) ? at : null;
}

export function isDue(item: Pick<ScheduledItem, "active" | "nextRunAt">, nowMs: number): boolean {
  const at = dueAtMs(item);
  return at !== null && at <= nowMs;
}
