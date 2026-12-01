import type { TaskDueStatus } from "@shared/types/tasks/taskSource.types";

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_MS = 24 * 60 * 60 * 1000;
/** Due within this many days (after today) counts as "soon". */
export const TASK_DUE_SOON_DAYS = 7;

/**
 * A due date as `YYYY-MM-DD`, or null when the value is not a real calendar date. Accepts the date part of an
 * ISO timestamp (as most issue trackers return) and YAML dates, which parse to Date objects.
 */
export function normalizeTaskDueDate(value: unknown): string | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString().slice(0, 10);
  if (typeof value !== "string") return null;
  const candidate = value.trim().slice(0, 10);
  const match = DATE_ONLY.exec(candidate);
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? candidate : null;
}

/** Today's calendar date in the user's local time zone, as `YYYY-MM-DD`. */
export function localDateKey(nowMs: number): string {
  const now = new Date(nowMs);
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

/** Whole days from `today` to `dueDate` (negative when overdue); both are `YYYY-MM-DD`. */
export function daysUntilDue(dueDate: string, today: string): number {
  return Math.round((Date.parse(`${dueDate}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / DAY_MS);
}

export function taskDueStatus(dueDate: string, today: string): TaskDueStatus {
  const days = daysUntilDue(dueDate, today);
  if (days < 0) return "overdue";
  if (days === 0) return "today";
  return days <= TASK_DUE_SOON_DAYS ? "soon" : "later";
}
