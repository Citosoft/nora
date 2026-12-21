import { ORG_LIMITS } from "@shared/org-server/constants";
import { workflowApprover, approvalOptions, conditionFields, actionFields, boundedValue, branchError } from "@shared/loops/steps";
import { compileSelect } from "@main/apps/selectRows";
import { loopReworkError } from "@shared/loopStages";
import type { LoopApprovalConfig, LoopDefinition, LoopRoleDefinition, SaveLoopDefinitionPayload } from "@shared/appTypes";
import { validateLoopLimits } from "@shared/loopLimits";
import { normalizeLoopTrigger } from "./loopTriggerValidation";

const MAX_TEXT_LENGTH = 20_000;
const MAX_DESCRIPTION_LENGTH = 2_000;
export const MAX_GOAL_HINT_LENGTH = 300;
export const MAX_DEFAULT_GOAL_LENGTH = 4_000;

function requiredText(value: string | null | undefined, name: string, maxLength = MAX_TEXT_LENGTH): string {
  if (value == null) {
    throw new Error(`${name} is required.`);
  }
  const normalized = value.trim();
  if (!normalized) {
    throw new Error(`${name} is required.`);
  }
  if (normalized.length > maxLength) {
    throw new Error(`${name} is too long.`);
  }
  return normalized;
}

function optionalText(value: string | null | undefined, name: string, maxLength: number): string {
  const normalized = (value ?? "").trim();
  if (normalized.length > maxLength) {
    throw new Error(`${name} is too long.`);
  }
  return normalized;
}

function validateRoleModel(role: LoopRoleDefinition): string | null {
  const model = optionalText(role.model, "role model", 512);
  if (!model) {
    return null;
  }
  return model;
}

function validateApprovalReviewFiles(files: readonly string[] | undefined): string[] | undefined {
  if (!files || files.length === 0) return undefined;
  const seen = new Set<string>();
  const normalized: string[] = [];
  for (const raw of files) {
    const trimmed = raw.trim().replaceAll("\\", "/").replace(/^\.\//, "");
    if (!trimmed) continue;
    if (trimmed.length > ORG_LIMITS.approvalAttachmentPathMaxLength) {
      throw new Error("Approval review file path is too long.");
    }
    if (trimmed.startsWith("/") || /^[A-Za-z]:/.test(trimmed) || trimmed.split("/").some((segment) => segment === "..")) {
      throw new Error("Approval review files must be workspace-relative paths.");
    }
    if (!seen.has(trimmed)) {
      seen.add(trimmed);
      normalized.push(trimmed);
    }
    if (normalized.length > ORG_LIMITS.approvalMaxAttachments) {
      throw new Error(`An approval stage can attach at most ${ORG_LIMITS.approvalMaxAttachments} review files.`);
    }
  }
  return normalized.length > 0 ? normalized : undefined;
}

function validateApprovalConfig(config: LoopApprovalConfig | null | undefined): LoopApprovalConfig {
  const approver = workflowApprover.safeParse(config?.approver ?? { kind: "role", role: "admin" });
  if (!approver.success) throw new Error("Approval stage has an invalid approver.");
  const rawHours = config?.expiresInHours;
  if (rawHours !== undefined && (!Number.isInteger(rawHours) || rawHours < 1 || rawHours > ORG_LIMITS.approvalMaxLifetimeHours)) {
    throw new Error(`Approval expiry must be between 1 and ${ORG_LIMITS.approvalMaxLifetimeHours} hours.`);
  }
  const reviewFiles = validateApprovalReviewFiles(config?.reviewFiles);
  return {
    ...approvalOptions.parse({
      approver: approver.data,
      ...(config?.channels ? { channels: config.channels } : {}),
      ...(config?.onTimeout ? { onTimeout: config.onTimeout } : {})
    }),
    ...(rawHours !== undefined ? { expiresInHours: rawHours } : {}),
    ...(reviewFiles ? { reviewFiles } : {})
  };
}

function validateRole(role: LoopRoleDefinition): LoopRoleDefinition {
  const base = { id: requiredText(role.id, "role id", 200), name: requiredText(role.name, "role name", 200),
    toolId: "", model: null, instructions: "" };
  if (role.kind === "condition") {
    const fields = conditionFields.parse(role);
    compileSelect(fields.expression);
    return { ...base, type: "condition", kind: "condition", ...fields };
  }
  if (role.kind === "connector-action") {
    const fields = actionFields.parse(role);
    boundedValue(fields.arguments);
    return { ...base, type: "connector-action", kind: "connector-action", ...fields };
  }
  if (role.kind !== "writer" && role.kind !== "reviewer" && role.kind !== "approval") {
    throw new Error("Workflow stage has an invalid kind.");
  }
  if (role.kind === "approval") {
    return {
      id: requiredText(role.id, "role id", 200),
      type: "approval", kind: "approval",
      name: requiredText(role.name, "role name", 200),
      toolId: "",
      model: null,
      instructions: requiredText(role.instructions, "approval instructions"),
      ...(role.reworkStageId ? { reworkStageId: requiredText(role.reworkStageId, "rework stage", 200) } : {}),
      approval: validateApprovalConfig(role.approval)
    };
  }
  const toolId = requiredText(role.toolId, "role tool", 200);
  return {
    id: requiredText(role.id, "role id", 200),
    type: "agent", kind: role.kind,
    name: requiredText(role.name, "role name", 200),
    toolId,
    ...(role.instanceId ? { instanceId: requiredText(role.instanceId, "provider instance", 512) } : {}),
    model: validateRoleModel(role),
    instructions: requiredText(role.instructions, "role instructions"),
    ...(role.botId ? { botId: requiredText(role.botId, "bot id", 64) } : {}),
    ...(role.reworkStageId ? { reworkStageId: requiredText(role.reworkStageId, "rework stage", 200) } : {})
  };
}

export function normalizeLoopDefinition(
  payload: SaveLoopDefinitionPayload,
  nowIso: string
): LoopDefinition {
  if (!payload?.definition) {
    throw new Error("Workflow payload is invalid.");
  }
  if (!Array.isArray(payload.definition.stages) || !payload.definition.stages.length) {
    throw new Error("A workflow needs at least one stage.");
  }
  if (!payload.definition.limits) throw new Error("Workflow limits are required.");
  const stages = payload.definition.stages.map(validateRole);
  const roleIds = stages.map((stage) => stage.id);
  if (new Set(roleIds).size !== roleIds.length) {
    throw new Error("Workflow role ids must be unique.");
  }
  const reworkError = branchError(stages) ?? loopReworkError(stages);
  if (reworkError) throw new Error(reworkError);
  const id = requiredText(payload.definition.id, "workflow id", 200);
  return {
    id,
    projectId: requiredText(payload.projectId, "project id", 300),
    name: requiredText(payload.definition.name, "workflow name", 200),
    description: optionalText(payload.definition.description, "workflow description", MAX_DESCRIPTION_LENGTH),
    goalHint: optionalText(payload.definition.goalHint, "goal prompt", MAX_GOAL_HINT_LENGTH),
    defaultGoal: optionalText(payload.definition.defaultGoal, "default goal", MAX_DEFAULT_GOAL_LENGTH),
    stages,
    limits: validateLoopLimits(payload.definition.limits),
    ...normalizeLoopTrigger(id, payload.definition.trigger, payload.definition.triggerEnabled),
    createdAt: payload.definition.createdAt || nowIso,
    updatedAt: nowIso
  };
}
