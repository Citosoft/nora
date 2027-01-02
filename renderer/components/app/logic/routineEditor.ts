import { effectiveMissedPolicy, newScheduleDraft, scheduleDraftFields, scheduleFromDraft } from "@shared/bots/routines/scheduleDraft";
import type { Routine, RoutineInput, RoutineTemplate, RoutineTrigger } from "@shared/types/bots/routines.types";
import type { RoutineDraft, RoutineTriggerDraftResult } from "@/components/app/types/botRoutines.types";
import { connectorPollDraftFields, connectorPollFromDraft, newConnectorPollDraft } from "./connectorPollDraft";

/** A weekday-morning routine in the machine's timezone, posted to the bot's chat. */
export function newRoutineDraft(workspaceId: string, now: Date): RoutineDraft {
  return { name: "", instruction: "", active: true, workspaceId, runIn: "chat", quietWhenOk: false, useHeartbeatFile: false,
    ...newScheduleDraft(now), trigger: "schedule", ...newConnectorPollDraft(), sourceRoutineId: "", onStatus: "succeeded" };
}

/** The draft fields a trigger sets; an absent trigger is a schedule. */
function triggerFields(trigger: RoutineTrigger | undefined): Partial<RoutineDraft> {
  if (!trigger) return { trigger: "schedule" };
  switch (trigger.kind) {
    case "schedule": return { trigger: trigger.kind };
    case "connector-poll": return { trigger: trigger.kind, ...connectorPollDraftFields(trigger) };
    case "after-routine": return { trigger: trigger.kind, sourceRoutineId: trigger.sourceRoutineId, onStatus: trigger.onStatus };
  }
}

export function routineDraft(routine: Routine, now: Date): RoutineDraft {
  return { ...newRoutineDraft(routine.workspaceId, now), name: routine.name, instruction: routine.instruction, active: routine.active,
    timezone: routine.timezone, runIn: routine.runIn, missedPolicy: routine.missedPolicy,
    quietWhenOk: !!routine.quietWhenOk, useHeartbeatFile: !!routine.useHeartbeatFile, ...scheduleDraftFields(routine.schedule), ...triggerFields(routine.trigger) };
}

/** Fills the draft from a template, keeping the workspace and timezone; a one-off keeps the draft's date, as a template's date is a placeholder. */
export function applyRoutineTemplate(draft: RoutineDraft, template: RoutineTemplate): RoutineDraft {
  const schedule = scheduleDraftFields(template.schedule);
  return { ...draft, name: template.name, instruction: template.instruction, runIn: template.runIn, trigger: "schedule", ...schedule,
    ...(template.schedule.kind === "once" ? { date: draft.date } : {}) };
}

/** The trigger the draft describes, checked against the routine contract so the editor never offers to save one main would refuse. */
export function routineTriggerFromDraft(draft: RoutineDraft): RoutineTriggerDraftResult {
  switch (draft.trigger) {
    case "schedule": return { ok: true, trigger: { kind: "schedule" } };
    case "after-routine": return draft.sourceRoutineId
      ? { ok: true, trigger: { kind: "after-routine", sourceRoutineId: draft.sourceRoutineId, onStatus: draft.onStatus } }
      : { ok: false, error: "Choose the routine to run after." };
    case "connector-poll": return connectorPollFromDraft(draft);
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
    missedPolicy: effectiveMissedPolicy(draft), quietWhenOk: draft.quietWhenOk, useHeartbeatFile: draft.useHeartbeatFile };
}
