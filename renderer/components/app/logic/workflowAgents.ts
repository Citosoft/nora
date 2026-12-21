import { modelName } from "@shared/providers/modelName";
import type { BotDefinition } from "@shared/types/bots/bots.types";
import { ORG_ROLES } from "@shared/org-server/roles";
import type { WorkflowApprover as Approver } from "@shared/types/loop.types";
import type { OrgRole } from "@shared/types/org-server/roles.types";
import type { WorkflowAgentSummary } from "@/components/app/types/workflowSurface.types";
import type { AgentCatalogEntry, LoopRoleDefinition, LoopRoleKind } from "@shared/appTypes";

export function workflowStageKindLabel(kind: LoopRoleKind): string {
  switch (kind) {
    case "writer": return "Work";
    case "reviewer": return "Review";
    case "condition": return "Condition";
    case "connector-action": return "Connector action";
    case "approval": return "Approval";
  }
}

export function encodeApproverOption(approver: Approver | undefined): string {
  if (approver?.kind === "me") return "me";
  const resolved = approver ?? { kind: "role", role: "admin" as const };
  return resolved.kind === "role" ? `role:${resolved.role}` : `user:${resolved.userId}`;
}

export function decodeApproverOption(value: string): Approver {
  if (value === "me") return { kind: "me" };
  if (value.startsWith("user:")) {
    const userId = value.slice("user:".length).trim();
    if (userId) return { kind: "user", userId };
  }
  const roleCandidate = value.startsWith("role:") ? value.slice("role:".length) : value;
  const matched = ORG_ROLES.find((role): role is OrgRole => role === roleCandidate);
  return { kind: "role", role: matched ?? "admin" };
}

export function describeWorkflowApprover(approver: Approver | undefined): string {
  if (approver?.kind === "me") return "Me";
  if (!approver || approver.kind === "role") {
    switch (approver?.role ?? "admin") {
      case "owner": return "Any owner";
      case "admin": return "Any admin or owner";
      case "builder": return "Any builder or above";
      case "member": return "Any member";
    }
  }
  return "Assigned teammate";
}

/** Shapes a workflow's ordered stages for display, naming each agent by its catalog label. */
export function buildWorkflowAgentSummaries(roles: readonly LoopRoleDefinition[], catalog: readonly AgentCatalogEntry[], bots: readonly BotDefinition[] = []): WorkflowAgentSummary[] {
  return roles.map((role) => {
    if (role.kind === "condition" || role.kind === "connector-action") {
      return { id: role.id, name: role.name, toolId: "", kind: role.kind, model: null,
        toolLabel: role.kind === "condition" ? role.expression : role.toolName };
    }
    if (role.kind === "approval") {
      return {
        id: role.id,
        name: role.name.trim() || "Approval",
        toolId: "",
        toolLabel: role.approval?.approver.kind === "me" ? "My approval" : `Organisation approval · ${describeWorkflowApprover(role.approval?.approver)}`,
        model: null,
        kind: role.kind
      };
    }
    const bot = bots.find((entry) => entry.id === role.botId);
    return {
      id: role.id,
      name: role.name.trim() || (role.kind === "writer" ? "Writer" : "Reviewer"),
      toolId: role.toolId,
      toolLabel: `${role.botId ? `${bot?.name ?? role.botId} · ` : ""}${catalog.find((tool) => tool.id === role.toolId)?.label ?? role.toolId}`,
      model: role.model ? modelName(role.model, role.toolId) : role.model,
      kind: role.kind,
      ...(role.botId ? { botId: role.botId, avatar: bot?.avatar } : {})
    };
  });
}
