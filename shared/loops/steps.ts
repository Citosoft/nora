import { z } from "zod";
import type { LoopRoleDefinition, WorkflowInput, WorkflowJson } from "../types/loop.types";
import { approverSchema } from "../org-server/approvals";

const field = z.string().trim().min(1).max(200);
export const workflowApprover = z.union([approverSchema, z.object({ kind: z.literal("me") }).strict()]);
export const approvalOptions = z.object({
  approver: workflowApprover,
  expiresInHours: z.number().int().positive().optional(),
  reviewFiles: z.array(field).optional(),
  channels: z.array(z.enum(["desktop", "phone"])).min(1).optional(),
  onTimeout: z.enum(["approve", "reject", "cancel"]).optional()
}).strict();
export const conditionFields = z.object({
  expression: z.string().trim().min(1).max(4000), whenTrue: field.nullable(), whenFalse: field.nullable()
});
export const actionFields = z.object({
  connectorId: field, toolName: field, arguments: z.record(z.string(), z.json())
});

export function branchError(stages: readonly LoopRoleDefinition[]): string | null {
  for (const [index, stage] of stages.entries()) {
    if (stage.kind !== "condition") continue;
    for (const target of [stage.whenTrue, stage.whenFalse]) {
      if (target !== null && stages.findIndex(entry => entry.id === target) <= index) {
        return stage.name + " must branch to a later stage or end the workflow.";
      }
    }
  }
  return null;
}

export function parseArguments(text: string): WorkflowInput {
  const value: unknown = JSON.parse(text);
  return z.record(z.string(), z.json()).parse(value);
}

export function boundedValue(value: WorkflowJson): WorkflowJson {
  if (JSON.stringify(value).length > 64000) throw new Error("Workflow data exceeds 64,000 characters. Select fewer fields.");
  return value;
}
