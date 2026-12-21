import type { LoopRoleDefinition } from "@shared/appTypes";

export function newWorkflowStage(toolId: string, number: number): LoopRoleDefinition {
  return { id: `stage-${crypto.randomUUID()}`, kind: "writer", name: number === 1 ? "Implementation" : `Stage ${number}`,
    toolId, model: null, instructions: number === 1 ? "Implement the assigned work and verify the result." : "Complete this stage using the results of earlier stages." };
}

export function moveWorkflowStage(stages: readonly LoopRoleDefinition[], index: number, direction: -1 | 1): LoopRoleDefinition[] {
  const result = [...stages];
  const target = index + direction;
  if (index < 0 || index >= result.length || target < 0 || target >= result.length) return result;
  [result[index], result[target]] = [result[target], result[index]];
  return result;
}

export function isStageReady(stage: LoopRoleDefinition): boolean {
  if (!stage.name.trim()) return false;
  switch (stage.kind) {
    case "condition": return !!stage.expression.trim();
    case "connector-action": return !!stage.connectorId.trim() && !!stage.toolName.trim();
    case "approval": return !!stage.instructions.trim();
    default: return !!stage.toolId && !!stage.instructions.trim();
  }
}

export function changeStageKind(stage: LoopRoleDefinition, kind: LoopRoleDefinition["kind"], toolId: string): LoopRoleDefinition {
  const base = { id: stage.id, name: stage.name, instructions: "", toolId: "", model: null };
  switch (kind) {
    case "condition": return { ...base, kind, type: kind, expression: "", whenTrue: null, whenFalse: null };
    case "connector-action": return { ...base, kind, type: kind, connectorId: "", toolName: "", arguments: {} };
    case "approval": return { ...base, kind, type: kind, instructions: stage.instructions, approval: { approver: { kind: "me" } } };
    default: return stage.kind === "writer" || stage.kind === "reviewer"
      ? { ...stage, kind } : { ...base, type: "agent", kind, toolId };
  }
}
