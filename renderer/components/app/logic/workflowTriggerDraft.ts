import { effectiveMissedPolicy, newScheduleDraft, scheduleDraftFields, scheduleFromDraft } from "@shared/bots/routines/scheduleDraft";
import { MANUAL_WORKFLOW_TRIGGER } from "@shared/loops/triggers";
import type { LoopTrigger } from "@shared/types/loopTrigger.types";
import type { LoopTriggerDraft, LoopTriggerDraftResult } from "@/components/app/types/workflowTrigger.types";
import { connectorPollDraftFields, connectorPollFromDraft, newConnectorPollDraft } from "./connectorPollDraft";

/** A manual, switched-off trigger with a weekday-morning schedule ready in case the user picks one. */
export function newLoopTriggerDraft(now: Date): LoopTriggerDraft {
  return { ...newScheduleDraft(now), ...newConnectorPollDraft(), trigger: "manual", enabled: false, afterWorkflowId: "", outcome: "completed" };
}

/** The draft fields a trigger sets. */
function triggerFields(trigger: LoopTrigger): Partial<LoopTriggerDraft> {
  switch (trigger.kind) {
    case "manual": return { trigger: trigger.kind };
    case "schedule": return { trigger: trigger.kind, ...scheduleDraftFields(trigger.schedule), timezone: trigger.timezone, missedPolicy: trigger.missedPolicy };
    case "connector-poll": return { trigger: trigger.kind, ...connectorPollDraftFields(trigger) };
    case "workflow-finished": return { trigger: trigger.kind, afterWorkflowId: trigger.workflowId, outcome: trigger.outcome };
  }
}

/** The draft for a stored workflow's trigger. */
export function loopTriggerDraft(trigger: LoopTrigger, enabled: boolean, now: Date): LoopTriggerDraft {
  return { ...newLoopTriggerDraft(now), ...triggerFields(trigger), enabled };
}

/** The trigger the draft describes, checked against the shared contract so the designer never offers to save one main would refuse. */
export function loopTriggerFromDraft(draft: LoopTriggerDraft, now: Date): LoopTriggerDraftResult {
  switch (draft.trigger) {
    case "manual": return { ok: true, trigger: MANUAL_WORKFLOW_TRIGGER };
    case "schedule": {
      if (!draft.timezone.trim() && draft.kind !== "interval") return { ok: false, error: "Enter a timezone." };
      return { ok: true, trigger: { kind: "schedule", schedule: scheduleFromDraft(draft, now), timezone: draft.timezone, missedPolicy: effectiveMissedPolicy(draft) } };
    }
    case "connector-poll": return connectorPollFromDraft(draft);
    case "workflow-finished": return draft.afterWorkflowId
      ? { ok: true, trigger: { kind: "workflow-finished", workflowId: draft.afterWorkflowId, outcome: draft.outcome } }
      : { ok: false, error: "Choose the workflow to run after." };
  }
}

/** What the designer saves: manual workflows are never "enabled", so the flag cannot linger from an earlier choice. */
export function loopTriggerSaveFields(draft: LoopTriggerDraft, now: Date): { trigger: LoopTrigger; triggerEnabled: boolean } {
  const result = loopTriggerFromDraft(draft, now);
  if (!result.ok) throw new Error(result.error);
  return { trigger: result.trigger, triggerEnabled: result.trigger.kind !== "manual" && draft.enabled };
}
