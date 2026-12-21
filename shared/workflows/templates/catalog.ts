import type { RoleSelection } from "@shared/types/personalization/roles.types";
import type { WorkflowTemplate } from "@shared/types/workflows/workflowTemplate.types";
import { DEVELOPER_TEMPLATES } from "./developer";
import { WORK_TEMPLATES } from "./work";

export const WORKFLOW_TEMPLATES: readonly WorkflowTemplate[] = [...DEVELOPER_TEMPLATES, ...WORK_TEMPLATES];

export interface WorkflowTemplateGroups {
  recommended: readonly WorkflowTemplate[];
  others: readonly WorkflowTemplate[];
}

/** Splits the catalog by role. A custom or missing role is treated as the general role. */
export function groupWorkflowTemplates(role: RoleSelection | null): WorkflowTemplateGroups {
  const roleId = role && role.id !== "custom" ? role.id : "general";
  const recommended = WORKFLOW_TEMPLATES.filter((template) => template.roles.includes(roleId));
  return { recommended, others: WORKFLOW_TEMPLATES.filter((template) => !recommended.includes(template)) };
}
