import type { TaskImportSource } from "@shared/types/tasks/importSources.types";

/**
 * Milliseconds until a source's next automatic sync, or null when it has no schedule.
 * Deadlines count from the last sync (or creation, before the first sync) rather than from
 * when Nora launched, so restarts neither postpone a sync nor skip one missed while closed:
 * an overdue source returns 0 and syncs straight away.
 */
export function msUntilNextTaskImportSync(source: TaskImportSource, nowMs: number): number | null {
  if (!source.enabled || !source.intervalMinutes) return null;
  const baseMs = Date.parse(source.lastSyncAt ?? source.createdAt);
  if (Number.isNaN(baseMs)) return 0;
  return Math.max(0, baseMs + source.intervalMinutes * 60 * 1000 - nowMs);
}
