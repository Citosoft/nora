import { CONNECTOR_GALLERY } from "@shared/connectors/gallery";
import type { Approver } from "@shared/types/org-server/approvals.types";
import type { OrgMember } from "@shared/types/org-server/organizations.types";
import type { OrgPolicyAction, OrgPolicyRule } from "@shared/types/org-server/policies.types";
import type { PolicyRulePreset } from "@shared/types/org-server/policyPresentation.types";
import type { OrgRole } from "@shared/types/org-server/roles.types";
import { resolveMemberName, roleLabel } from "./memberPresentation";

export const POLICY_ACTION_LABELS: Readonly<Record<OrgPolicyAction, string>> = {
  "require-approval": "Require approval",
  block: "Block",
  allow: "Allow"
};

/** Who approves when a rule does not say. */
export const DEFAULT_POLICY_APPROVER: Approver = { kind: "role", role: "admin" };

export const POLICY_RULE_PRESETS: readonly PolicyRulePreset[] = [
  {
    label: "Approve outgoing emails",
    rule: { connector: "gmail", toolPattern: "*send*", action: "require-approval", approver: DEFAULT_POLICY_APPROVER, reason: "External emails require admin sign-off." }
  },
  {
    label: "Approve destructive deletes",
    rule: { connector: "*", toolPattern: "*delete*", action: "require-approval", approver: DEFAULT_POLICY_APPROVER, reason: "Deleting records requires admin sign-off." }
  },
  {
    label: "Approve Slack posts",
    rule: { connector: "slack", toolPattern: "*post*", action: "require-approval", approver: DEFAULT_POLICY_APPROVER, reason: "Posting to Slack requires approval." }
  }
];

export function connectorDisplayName(id: string): string {
  if (id === "*") return "Any connector";
  return CONNECTOR_GALLERY.find((entry) => entry.id === id)?.name ?? id;
}

export function roleApproverLabel(role: OrgRole): string {
  return `Any ${roleLabel(role).toLowerCase()} or above`;
}

export function approverLabel(approver: Approver = DEFAULT_POLICY_APPROVER, members: readonly OrgMember[]): string {
  return approver.kind === "role" ? roleApproverLabel(approver.role) : resolveMemberName(approver.userId, members);
}

/** Whether two rules cover the same calls with the same outcome, whoever approves them. */
export function samePolicyRule(left: Omit<OrgPolicyRule, "id">, right: Omit<OrgPolicyRule, "id">): boolean {
  return left.connector === right.connector && left.toolPattern === right.toolPattern && left.action === right.action;
}

export function newPolicyRuleId(): string {
  return `rule_${crypto.randomUUID().replaceAll("-", "").slice(0, 12)}`;
}
