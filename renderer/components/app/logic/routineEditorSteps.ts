import { describeRoutineWhen } from "@shared/bots/routines/describe";
import { ROUTINE_TEMPLATES } from "@shared/bots/routines/templates";
import { ROUTINE_RUN_PLACE_LABELS } from "@/components/app/constants/routineLabels";
import { routineInputFromDraft, routineTriggerFromDraft } from "./routineEditor";
import type { NativeWorkspace } from "@shared/types/personalization/workspaces.types";
import type { RoutineDraft, RoutineEditorStep, RoutineEditorStepInfo } from "@/components/app/types/botRoutines.types";

const NEW_STEPS: readonly RoutineEditorStep[] = ["template", "task", "schedule", "delivery"];
const EDIT_STEPS: readonly RoutineEditorStep[] = ["task", "schedule", "delivery"];

export function routineEditorStepOrder(isNew: boolean): readonly RoutineEditorStep[] {
  return isNew ? NEW_STEPS : EDIT_STEPS;
}

/** Whether the schedule fields are filled in; main checks the schedule itself. */
function scheduleFilled(draft: RoutineDraft): boolean {
  return !!draft.timezone.trim() && (draft.kind !== "custom" || !!draft.expression.trim())
    && (!["daily", "weekdays", "weekly", "monthly", "once"].includes(draft.kind) || !!draft.time) && (draft.kind !== "once" || !!draft.date);
}

/**
 * Whether a step has what saving needs. The "when" step needs a valid trigger; an event trigger hides the schedule fields, so
 * only a schedule trigger needs them filled in.
 */
function stepComplete(step: RoutineEditorStep, draft: RoutineDraft): boolean {
  switch (step) {
    case "template": return true;
    case "task": return !!draft.name.trim() && !!draft.instruction.trim();
    case "schedule": return routineTriggerFromDraft(draft).ok && (draft.trigger !== "schedule" || scheduleFilled(draft));
    case "delivery": return !!draft.workspaceId;
  }
}

/** Each step with a one-line summary of what it holds, for the step rail; `routineName` names a chained source routine. */
export function routineEditorSteps(isNew: boolean, draft: RoutineDraft, templateId: string | null, workspaces: readonly NativeWorkspace[],
  routineName: (id: string) => string | null): RoutineEditorStepInfo[] {
  const summaries: Record<RoutineEditorStep, string> = {
    template: ROUTINE_TEMPLATES.find((template) => template.id === templateId)?.name ?? "Blank routine",
    task: draft.name.trim() || "Name and instructions",
    schedule: stepComplete("schedule", draft) ? describeRoutineWhen(routineInputFromDraft(draft, "summary", new Date()), routineName) : "When it runs",
    delivery: `${workspaces.find((entry) => entry.id === draft.workspaceId)?.name ?? "Choose a workspace"} · ${ROUTINE_RUN_PLACE_LABELS[draft.runIn].short}`
  };
  const titles: Record<RoutineEditorStep, string> = { template: "Start from", task: "Task", schedule: "When", delivery: "Delivery" };
  return routineEditorStepOrder(isNew).map((id) => ({ id, title: titles[id], summary: summaries[id], complete: stepComplete(id, draft) }));
}

/** A step can be opened once every step before it is complete, so the user never lands past a gap. */
export function routineStepReachable(steps: readonly RoutineEditorStepInfo[], step: RoutineEditorStep): boolean {
  const index = steps.findIndex((entry) => entry.id === step);
  return index >= 0 && steps.slice(0, index).every((entry) => entry.complete);
}
