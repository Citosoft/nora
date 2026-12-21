import { localTimezone } from "@shared/bots/routines/schedule";
import type { RoutineSchedule } from "@shared/types/bots/routines.types";
import type { RoutineScheduleDraft } from "@/components/app/types/botRoutines.types";

const pad = (value: number): string => String(value).padStart(2, "0");

/** Tomorrow's date as "YYYY-MM-DD" on the local clock, the default for a one-time schedule. */
function tomorrow(now: Date): string {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return `${next.getFullYear()}-${pad(next.getMonth() + 1)}-${pad(next.getDate())}`;
}

/** A weekday-morning schedule in the machine's timezone. */
export function newScheduleDraft(now: Date): RoutineScheduleDraft {
  return { timezone: localTimezone(), missedPolicy: "skip", kind: "weekdays", time: "09:00", minute: 0, weekday: 1, day: 1, amount: 1, unit: "hours",
    anchorAt: null, expression: "0 9 * * 1-5", date: tomorrow(now) };
}

/** The draft fields a schedule sets; the other fields keep what the user typed. */
export function scheduleDraftFields(schedule: RoutineSchedule): Partial<RoutineScheduleDraft> {
  switch (schedule.kind) {
    case "hourly": return { kind: schedule.kind, minute: schedule.minute };
    case "daily": case "weekdays": return { kind: schedule.kind, time: schedule.time };
    case "weekly": return { kind: schedule.kind, weekday: schedule.weekday, time: schedule.time };
    case "monthly": return { kind: schedule.kind, day: schedule.day, time: schedule.time };
    case "interval": return { kind: schedule.kind, amount: schedule.amount, unit: schedule.unit, anchorAt: schedule.anchorAt };
    case "custom": return { kind: schedule.kind, expression: schedule.expression };
    case "once": return { kind: schedule.kind, date: schedule.date, time: schedule.time };
  }
}

export function scheduleFromDraft(draft: RoutineScheduleDraft, now: Date): RoutineSchedule {
  switch (draft.kind) {
    case "hourly": return { kind: "hourly", minute: draft.minute };
    case "daily": return { kind: "daily", time: draft.time };
    case "weekdays": return { kind: "weekdays", time: draft.time };
    case "weekly": return { kind: "weekly", weekday: draft.weekday, time: draft.time };
    case "monthly": return { kind: "monthly", day: draft.day, time: draft.time };
    // A new interval counts from now; an edited one keeps its anchor so the rhythm does not shift.
    case "interval": return { kind: "interval", amount: draft.amount, unit: draft.unit, anchorAt: draft.anchorAt ?? now.toISOString() };
    case "custom": return { kind: "custom", expression: draft.expression.trim() };
    case "once": return { kind: "once", date: draft.date, time: draft.time };
  }
}

/** A missed one-off has no later occurrence, so one-time schedules always run when Nora reopens. */
export function effectiveMissedPolicy(draft: Pick<RoutineScheduleDraft, "kind" | "missedPolicy">): RoutineScheduleDraft["missedPolicy"] {
  return draft.kind === "once" ? "run-once" : draft.missedPolicy;
}
