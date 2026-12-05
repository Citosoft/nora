import { z } from "zod";
import { MAX_BUDGET_USD, MAX_TASK_BUDGET_TOKENS } from "@shared/conversations/budget";
import type { BotGuardrails, BotQuietHours } from "@shared/types/bots/guardrails.types";

const wallClockTimeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Times are HH:MM on a 24-hour clock");
function isKnownTimezone(timezone: string): boolean {
  try { new Intl.DateTimeFormat("en-US", { timeZone: timezone }).format(); return true; } catch { return false; }
}

export const DEFAULT_AUTO_PAUSE_FAILURES = 3;
export const MAX_AUTO_PAUSE_FAILURES = 20;
export const MAX_RUNS_PER_DAY = 500;
export { MAX_BUDGET_USD, MAX_TASK_BUDGET_TOKENS };

export const QUIET_HOURS_POLICIES = ["skip", "defer"] as const;

export const botQuietHoursSchema = z.object({
  enabled: z.boolean(),
  /** Local wall-clock start time ("HH:MM", 24-hour), e.g. "22:00". */
  start: wallClockTimeSchema,
  /** Local wall-clock end time ("HH:MM", 24-hour), e.g. "08:00". */
  end: wallClockTimeSchema,
  timezone: z.string().min(1).max(64).refine(isKnownTimezone, "Unknown timezone"),
  policy: z.enum(QUIET_HOURS_POLICIES)
}).strict();

export const botGuardrailsSchema = z.object({
  quietHours: botQuietHoursSchema.optional(),
  /** Auto-pause a routine after this many consecutive failures (0 disables auto-pause; omitted defaults to 3). */
  autoPauseAfterFailures: z.number().int().min(0).max(MAX_AUTO_PAUSE_FAILURES).optional(),
  /** Optional ceiling on routine runs per UTC/local day across this bot's routines (null/omitted = unlimited). */
  maxRunsPerDay: z.number().int().min(1).max(MAX_RUNS_PER_DAY).nullable().optional(),
  /** Optional per-run USD spending cap for routine runs when the provider supports it (null/omitted = unlimited). */
  maxBudgetUsd: z.number().finite().positive().max(MAX_BUDGET_USD).nullable().optional(),
  /** Optional API-side token task budget for routine runs when the provider supports it (null/omitted = unlimited). */
  taskBudgetTokens: z.number().int().positive().max(MAX_TASK_BUDGET_TOKENS).nullable().optional()
}).strict();

function minutesOf(time: string): number {
  const [hour = 0, minute = 0] = time.split(":").map(Number);
  return hour * 60 + minute;
}

function zonedClockParts(date: Date, timezone: string): { year: number; month: number; day: number; hour: number; minute: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).formatToParts(date);
  const read = (type: string): number => Number(parts.find((part) => part.type === type)?.value ?? 0);
  const rawHour = read("hour");
  return { year: read("year"), month: read("month"), day: read("day"), hour: rawHour === 24 ? 0 : rawHour, minute: read("minute") };
}

/** True when `now` falls inside the configured quiet-hours window in `quietHours.timezone`. Supports overnight spans (e.g. 22:00 → 08:00). */
export function isWithinQuietHours(quietHours: BotQuietHours | undefined, now: Date): boolean {
  if (!quietHours?.enabled) return false;
  const start = minutesOf(quietHours.start);
  const end = minutesOf(quietHours.end);
  if (start === end) return false;
  const clock = zonedClockParts(now, quietHours.timezone);
  const current = clock.hour * 60 + clock.minute;
  return start < end ? current >= start && current < end : current >= start || current < end;
}

/**
 * Returns the first instant strictly after `now` when the quiet window ends (to the minute),
 * so `policy: "defer"` can reschedule a routine cleanly for morning / end of quiet hours.
 */
export function quietHoursEndInstant(quietHours: BotQuietHours, now: Date): Date {
  const startMinute = Math.floor(now.getTime() / 60_000) * 60_000;
  // Walk forward in coarse 15-minute steps then refine to the exact minute (at most 24 hours).
  for (let step = 1; step <= 24 * 4 + 2; step += 1) {
    const probe = new Date(startMinute + step * 15 * 60_000);
    if (!isWithinQuietHours(quietHours, probe)) {
      let exact = probe;
      for (let back = 1; back <= 15; back += 1) {
        const earlier = new Date(probe.getTime() - back * 60_000);
        if (earlier.getTime() <= now.getTime() || isWithinQuietHours(quietHours, earlier)) {
          return exact;
        }
        exact = earlier;
      }
      return exact;
    }
  }
  return new Date(now.getTime() + 60 * 60_000);
}

export function effectiveAutoPauseThreshold(guardrails: BotGuardrails | undefined): number {
  return guardrails?.autoPauseAfterFailures ?? DEFAULT_AUTO_PAUSE_FAILURES;
}
