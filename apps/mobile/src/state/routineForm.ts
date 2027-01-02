import { routineDateSchema, routineInputSchema } from "@shared/bots/routines/contracts";
import { effectiveMissedPolicy, newScheduleDraft, scheduleFromDraft } from "@shared/bots/routines/scheduleDraft";
import type { PhoneScheduleKind, RoutineForm, RoutineFormResult } from "@/types/routineEditor.types";

export const ROUTINE_REPEATS: readonly { id: PhoneScheduleKind; text: string }[] = [
  { id: "hourly", text: "Hourly" }, { id: "daily", text: "Every day" }, { id: "weekdays", text: "Weekdays" },
  { id: "weekly", text: "Weekly" }, { id: "monthly", text: "Monthly" }, { id: "once", text: "Once" }
];

/** A weekday-morning routine on this phone's clock that reports in the bot's chat. */
export function newRoutineForm(workspaceId: string, now: Date): RoutineForm {
  return { ...newScheduleDraft(now), kind: "weekdays", minute: "0", day: "1", name: "", instruction: "", workspaceId, runIn: "chat" };
}

/** A typed time as "HH:MM": "9", "9:30", "0930" and "9:30 pm" all work. Null when it is not a time. */
export function parseRoutineTime(text: string): string | null {
  const match = /^(\d{1,2})(?:[:.]?(\d{2}))?\s*(am|pm)?$/i.exec(text.trim());
  if (!match) return null;
  const half = match[3]?.toLowerCase();
  const typed = Number(match[1]);
  if (half && (typed < 1 || typed > 12)) return null;
  const hour = half ? typed % 12 + (half === "pm" ? 12 : 0) : typed;
  const minute = Number(match[2] ?? 0);
  return hour > 23 || minute > 59 ? null : `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

function wholeNumber(text: string, min: number, max: number): number | null {
  const value = /^\d{1,2}$/.test(text.trim()) ? Number(text) : Number.NaN;
  return value >= min && value <= max ? value : null;
}

/** The routine the form describes, or the first thing to correct. */
export function routineInputFromForm(form: RoutineForm, botId: string, now: Date): RoutineFormResult {
  const refuse = (error: string): RoutineFormResult => ({ ok: false, error });
  const { kind } = form;
  if (!form.name.trim()) return refuse("Give the routine a name.");
  if (!form.instruction.trim()) return refuse("Say what the bot should do.");
  const time = parseRoutineTime(form.time);
  if (kind !== "hourly" && !time) return refuse("Enter a time such as 09:00.");
  const minute = wholeNumber(form.minute, 0, 59);
  if (kind === "hourly" && minute === null) return refuse("Enter a minute from 0 to 59.");
  const day = wholeNumber(form.day, 1, 31);
  if (kind === "monthly" && day === null) return refuse("Enter a day from 1 to 31.");
  const date = form.date.trim();
  if (kind === "once" && !routineDateSchema.safeParse(date).success) return refuse("Enter a date such as 2027-01-31.");
  const schedule = scheduleFromDraft({ ...form, time: time ?? form.time, minute: minute ?? 0, day: day ?? 1, date }, now);
  // The form is on this phone's clock, as a date and time without a zone are read here.
  if (schedule.kind === "once" && new Date(`${schedule.date}T${schedule.time}`) <= now) return refuse("Choose a date and time that are still to come.");
  const parsed = routineInputSchema.safeParse({ botId, name: form.name, instruction: form.instruction, active: true, timezone: form.timezone, schedule,
    trigger: { kind: "schedule" }, workspaceId: form.workspaceId, runIn: form.runIn, missedPolicy: effectiveMissedPolicy(form) });
  return parsed.success ? { ok: true, input: parsed.data } : refuse(parsed.error.issues[0]?.message ?? "Check the routine's details.");
}
