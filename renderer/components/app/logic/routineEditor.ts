import { ROUTINE_MINIMUM_INTERVAL_MINUTES, routineTriggerSchema } from "@shared/bots/routines/contracts";
import { localTimezone } from "@shared/bots/routines/schedule";
import type { Routine, RoutineInput, RoutineSchedule, RoutineTemplate, RoutineTrigger } from "@shared/types/bots/routines.types";
import type { RoutineDraft, RoutineToolArgsResult, RoutineTriggerDraftResult } from "@/components/app/types/botRoutines.types";

/** How often a new connector trigger checks, in minutes. */
const DEFAULT_POLL_MINUTES = 15;

const pad = (value: number): string => String(value).padStart(2, "0");

/** Tomorrow's date as "YYYY-MM-DD" on the local clock, the default for a one-time routine. */
function tomorrow(now: Date): string {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return `${next.getFullYear()}-${pad(next.getMonth() + 1)}-${pad(next.getDate())}`;
}

/** A weekday-morning routine in the machine's timezone, posted to the bot's chat. */
export function newRoutineDraft(workspaceId: string, now: Date): RoutineDraft {
  return { name: "", instruction: "", active: true, timezone: localTimezone(), workspaceId, runIn: "chat", missedPolicy: "skip",
    quietWhenOk: false, useHeartbeatFile: false,
    kind: "weekdays", time: "09:00", minute: 0, weekday: 1, day: 1, amount: 1, unit: "hours", anchorAt: null, expression: "0 9 * * 1-5", date: tomorrow(now),
    trigger: "schedule", connectorId: "", tool: "", toolArgs: "", select: "", idField: "", pollMinutes: DEFAULT_POLL_MINUTES, sourceRoutineId: "", onStatus: "succeeded" };
}

/** The draft fields a schedule sets; the other fields keep what the user typed. */
function scheduleFields(schedule: RoutineSchedule): Partial<RoutineDraft> {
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

/** The draft fields a trigger sets; an absent trigger is a schedule. */
function triggerFields(trigger: RoutineTrigger | undefined): Partial<RoutineDraft> {
  if (!trigger) return { trigger: "schedule" };
  switch (trigger.kind) {
    case "schedule": return { trigger: trigger.kind };
    case "connector-poll": return { trigger: trigger.kind, connectorId: trigger.connectorId, tool: trigger.tool,
      toolArgs: Object.keys(trigger.args).length ? JSON.stringify(trigger.args, null, 2) : "", select: trigger.select ?? "", idField: trigger.idField ?? "",
      pollMinutes: trigger.pollMinutes };
    case "after-routine": return { trigger: trigger.kind, sourceRoutineId: trigger.sourceRoutineId, onStatus: trigger.onStatus };
  }
}

export function routineDraft(routine: Routine, now: Date): RoutineDraft {
  return { ...newRoutineDraft(routine.workspaceId, now), name: routine.name, instruction: routine.instruction, active: routine.active,
    timezone: routine.timezone, runIn: routine.runIn, missedPolicy: routine.missedPolicy,
    quietWhenOk: !!routine.quietWhenOk, useHeartbeatFile: !!routine.useHeartbeatFile, ...scheduleFields(routine.schedule), ...triggerFields(routine.trigger) };
}

/** Fills the draft from a template, keeping the workspace and timezone; a one-off keeps the draft's date, as a template's date is a placeholder. */
export function applyRoutineTemplate(draft: RoutineDraft, template: RoutineTemplate): RoutineDraft {
  const schedule = scheduleFields(template.schedule);
  return { ...draft, name: template.name, instruction: template.instruction, runIn: template.runIn, trigger: "schedule", ...schedule,
    ...(template.schedule.kind === "once" ? { date: draft.date } : {}) };
}

function scheduleFromDraft(draft: RoutineDraft, now: Date): RoutineSchedule {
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

/** Reads typed tool arguments: blank is none, anything else must be a JSON object. */
export function parseRoutineToolArgs(text: string): RoutineToolArgsResult {
  if (!text.trim()) return { ok: true, args: {} };
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch { return { ok: false, error: "Arguments must be valid JSON." }; }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return { ok: false, error: "Arguments must be a JSON object, such as {\"state\": \"open\"}." };
  return { ok: true, args: Object.fromEntries(Object.entries(parsed)) };
}

/** The first thing stopping a connector trigger from saving, in the editor's words. */
function connectorTriggerProblem(draft: RoutineDraft, path: PropertyKey | undefined): string {
  switch (path) {
    case "connectorId": return "Choose a connector.";
    case "tool": return "Choose the tool to check.";
    case "pollMinutes": return `Check at least every ${ROUTINE_MINIMUM_INTERVAL_MINUTES} minutes and at most once a day.`;
    case "select": return "The JSONata expression is too long.";
    case "idField": return "The id field name is too long.";
    default: return draft.connectorId ? "Check the connector settings." : "Choose a connector.";
  }
}

/** The trigger the draft describes, checked against the routine contract so the editor never offers to save one main would refuse. */
export function routineTriggerFromDraft(draft: RoutineDraft): RoutineTriggerDraftResult {
  switch (draft.trigger) {
    case "schedule": return { ok: true, trigger: { kind: "schedule" } };
    case "after-routine": return draft.sourceRoutineId
      ? { ok: true, trigger: { kind: "after-routine", sourceRoutineId: draft.sourceRoutineId, onStatus: draft.onStatus } }
      : { ok: false, error: "Choose the routine to run after." };
    case "connector-poll": {
      const args = parseRoutineToolArgs(draft.toolArgs);
      if (!args.ok) return args;
      const select = draft.select.trim();
      const idField = draft.idField.trim();
      const parsed = routineTriggerSchema.safeParse({ kind: "connector-poll", connectorId: draft.connectorId, tool: draft.tool.trim(), args: args.args,
        ...(select ? { select } : {}), ...(idField ? { idField } : {}), pollMinutes: draft.pollMinutes });
      return parsed.success ? { ok: true, trigger: parsed.data } : { ok: false, error: connectorTriggerProblem(draft, parsed.error.issues[0]?.path[0]) };
    }
  }
}

/**
 * What the editor saves; one-time routines default to running when Nora reopens, as a missed one-off has no later occurrence.
 * The trigger and heartbeat flags are always sent, because main merges an edit over the stored routine and an omitted field
 * would keep its old value. Callers save only a draft whose trigger is valid (`routineTriggerFromDraft`).
 */
export function routineInputFromDraft(draft: RoutineDraft, botId: string, now: Date): RoutineInput {
  const trigger = routineTriggerFromDraft(draft);
  if (!trigger.ok) throw new Error(trigger.error);
  return { botId, name: draft.name.trim(), instruction: draft.instruction.trim(), active: draft.active, timezone: draft.timezone,
    schedule: scheduleFromDraft(draft, now), trigger: trigger.trigger, workspaceId: draft.workspaceId, runIn: draft.runIn,
    missedPolicy: draft.kind === "once" ? "run-once" : draft.missedPolicy, quietWhenOk: draft.quietWhenOk, useHeartbeatFile: draft.useHeartbeatFile };
}
