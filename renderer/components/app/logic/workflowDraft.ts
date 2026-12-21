import { buildLoopLimitsFromDraft, DEFAULT_LOOP_LIMITS_DRAFT, loopLimitsToDraft } from "@shared/loopLimits";
import type { LoopDefinition, SaveLoopDefinitionPayload } from "@shared/types/loop.types";
import type { LoopDefinitionDraft } from "@/components/app/types/loopDesigner.types";
import { loopTriggerDraft, loopTriggerSaveFields, newLoopTriggerDraft } from "./workflowTriggerDraft";
import type { LoopRoleDefinition } from "@shared/types/loop.types";
import type { WorkflowTemplate, WorkflowTemplateStep } from "@shared/types/workflows/workflowTemplate.types";
import { newWorkflowStage } from "./workflowStages";

/** A new workflow: one stage on the first available agent, run manually. */
export function newWorkflowDraft(id: string, toolId: string, now: Date): LoopDefinitionDraft {
  return { id, name: "Delivery workflow", description: "", goalHint: "", defaultGoal: "", stages: [newWorkflowStage(toolId, 1)], trigger: newLoopTriggerDraft(now), ...DEFAULT_LOOP_LIMITS_DRAFT };
}

function stageFromTemplate(step: WorkflowTemplateStep, toolId: string): LoopRoleDefinition {
  const id = `stage-${crypto.randomUUID()}`;
  if (step.kind === "approval") {
    return { id, type: "approval", kind: "approval", name: step.name, toolId: "", model: null, instructions: step.instructions, approval: { approver: { kind: "me" } } };
  }
  return { id, kind: step.kind, name: step.name, toolId, model: null, instructions: step.instructions };
}

/** A new workflow pre-filled from a built-in template; agent steps use `toolId`, the user's first available agent. */
export function workflowDraftFromTemplate(template: WorkflowTemplate, id: string, toolId: string, now: Date): LoopDefinitionDraft {
  return { ...newWorkflowDraft(id, toolId, now), name: template.title, description: template.summary, goalHint: template.goalHint,
    stages: template.steps.map((step) => stageFromTemplate(step, toolId)) };
}

export function workflowDraftFromDefinition(definition: LoopDefinition, now: Date): LoopDefinitionDraft {
  return { id: definition.id, name: definition.name, description: definition.description, goalHint: definition.goalHint, defaultGoal: definition.defaultGoal, stages: definition.stages,
    trigger: loopTriggerDraft(definition.trigger, definition.triggerEnabled, now), ...loopLimitsToDraft(definition.limits), createdAt: definition.createdAt };
}

/** What the designer saves. Callers save only a draft whose trigger is valid (`loopTriggerFromDraft`). */
export function workflowPayloadFromDraft(draft: LoopDefinitionDraft, now: Date): SaveLoopDefinitionPayload["definition"] {
  return { id: draft.id, name: draft.name.trim(), description: draft.description.trim(), goalHint: draft.goalHint.trim(), defaultGoal: draft.defaultGoal.trim(),
    stages: draft.stages.map((stage) => ({ ...stage, name: stage.name.trim(), instructions: stage.instructions.trim() })),
    limits: buildLoopLimitsFromDraft(draft), ...loopTriggerSaveFields(draft.trigger, now), ...(draft.createdAt ? { createdAt: draft.createdAt } : {}) };
}
