import type { LoopRoleDefinition } from "@shared/appTypes";
import type { LoopTriggerDraft } from "@/components/app/types/workflowTrigger.types";

export type LoopDesignerStep = "trigger" | "basics" | "stages" | "limits";

export interface LoopDefinitionDraft {
  id: string;
  name: string;
  description: string;
  goalHint: string;
  defaultGoal: string;
  stages: LoopRoleDefinition[];
  /** When the workflow starts by itself, as typed; manual until the user picks otherwise. */
  trigger: LoopTriggerDraft;
  maxIterations: number;
  maxDurationMinutes: number;
  roleTimeoutMinutes: number;
  createdAt?: string;
}


export type LoopRunGoalKind = "spec" | "task" | "custom";
export type LoopRunStep = "goal" | "limits" | "review";

export interface LoopRunLimitsDraft {
  maxIterations: number;
  maxDurationMinutes: number;
  roleTimeoutMinutes: number;
}
