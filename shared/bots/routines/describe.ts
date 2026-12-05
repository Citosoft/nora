import type { Routine, RoutineSchedule, RoutineTrigger } from "@shared/types/bots/routines.types";

export const ROUTINE_WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;

function ordinal(value: number): string {
  const tens = value % 100;
  if (tens >= 11 && tens <= 13) return `${value}th`;
  return `${value}${["th", "st", "nd", "rd"][value % 10] ?? "th"}`;
}

function plural(amount: number, unit: string): string {
  return amount === 1 ? unit.replace(/s$/, "") : `${amount} ${unit}`;
}

/** One line for a schedule, such as "Weekdays at 09:00" or "Every 2 hours"; times are on the routine's own clock. */
export function describeRoutineSchedule(schedule: RoutineSchedule): string {
  switch (schedule.kind) {
    case "hourly": return `Every hour at :${String(schedule.minute).padStart(2, "0")}`;
    case "daily": return `Every day at ${schedule.time}`;
    case "weekdays": return `Weekdays at ${schedule.time}`;
    case "weekly": return `Every ${ROUTINE_WEEKDAY_NAMES[schedule.weekday]} at ${schedule.time}`;
    case "monthly": return `Monthly on the ${ordinal(schedule.day)} at ${schedule.time}`;
    case "interval": return `Every ${plural(schedule.amount, schedule.unit)}`;
    case "custom": return `Cron: ${schedule.expression}`;
    case "once": return `Once on ${schedule.date} at ${schedule.time}`;
  }
}

/** One line for an event trigger, or null for an ordinary schedule; `routineName` resolves a chained source routine's id. */
export function describeRoutineTrigger(trigger: RoutineTrigger | undefined, routineName: (id: string) => string | null): string | null {
  if (!trigger) return null;
  switch (trigger.kind) {
    case "schedule": return null;
    case "connector-poll": return `When ${trigger.tool} has new or changed items (checked every ${plural(trigger.pollMinutes, "minutes")})`;
    case "after-routine": {
      const source = routineName(trigger.sourceRoutineId);
      return `After ${source ? `"${source}"` : "another routine"} ${trigger.onStatus === "any" ? "finishes" : "succeeds"}`;
    }
  }
}

/** When a routine runs: its event trigger when it has one, otherwise its schedule. */
export function describeRoutineWhen(routine: Pick<Routine, "schedule" | "trigger">, routineName: (id: string) => string | null): string {
  return describeRoutineTrigger(routine.trigger, routineName) ?? describeRoutineSchedule(routine.schedule);
}

/** An instant on the routine's clock, such as "Mon 17 Nov, 09:00 (Europe/London)". */
export function formatRoutineInstant(iso: string, timezone: string): string {
  const text = new Intl.DateTimeFormat("en-GB", { timeZone: timezone, weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
    hourCycle: "h23" }).format(new Date(iso));
  return `${text} (${timezone})`;
}
