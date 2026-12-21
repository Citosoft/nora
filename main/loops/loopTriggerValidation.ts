import { RoutineScheduleError, validateRoutineSchedule } from "@shared/bots/routines/schedule";
import { MANUAL_TRIGGER_FIELDS, workflowTriggerSchema } from "@shared/loops/triggers";
import type { LoopTrigger } from "@shared/types/loopTrigger.types";

export interface NormalizedLoopTrigger {
  trigger: LoopTrigger;
  triggerEnabled: boolean;
}

/**
 * Validates a workflow's "When should this run?" setting. Absent values mean a manual, disabled trigger.
 * Manual triggers are never "enabled"; automatic triggers keep the requested flag (callers default it to false).
 * Whether a `workflow-finished` target exists cannot be checked here, only that it is not the workflow itself.
 */
export function normalizeLoopTrigger(
  workflowId: string,
  trigger: LoopTrigger | undefined,
  triggerEnabled: boolean | undefined
): NormalizedLoopTrigger {
  if (trigger === undefined) return MANUAL_TRIGGER_FIELDS;
  const parsed = workflowTriggerSchema.safeParse(trigger);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const where = issue?.path.length ? ` (${issue.path.join(".")})` : "";
    throw new Error(`This workflow's trigger is not valid${where}: ${issue?.message ?? "unknown problem"}.`);
  }
  const valid = parsed.data;
  if (valid.kind === "manual") return MANUAL_TRIGGER_FIELDS;
  if (valid.kind === "schedule") {
    try {
      validateRoutineSchedule(valid.schedule, valid.timezone);
    } catch (error) {
      if (error instanceof RoutineScheduleError) {
        throw new Error(error.message.replace("Routines can", "Workflows can"));
      }
      throw error;
    }
  }
  if (valid.kind === "workflow-finished" && valid.workflowId === workflowId) {
    throw new Error("A workflow cannot be set to run after itself. Choose a different workflow.");
  }
  return { trigger: valid, triggerEnabled: triggerEnabled === true };
}
