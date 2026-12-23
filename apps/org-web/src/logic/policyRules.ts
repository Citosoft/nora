import { DEFAULT_POLICY_APPROVER, newPolicyRuleId } from "@shared/org-server/policyPresentation";
import { ORG_ROLES } from "@shared/org-server/roles";
import type { Approver } from "@shared/types/org-server/approvals.types";
import type { OrgPolicyRule } from "@shared/types/org-server/policies.types";
import type { ApproverChoice, RuleDraft } from "@/types/governance.types";

export function approverChoice(approver: Approver): ApproverChoice {
  return approver.kind === "role" ? `role:${approver.role}` : `user:${approver.userId}`;
}

function approverFrom(choice: ApproverChoice): Approver {
  const value = choice.slice(choice.indexOf(":") + 1);
  if (choice.startsWith("user:")) return { kind: "user", userId: value };
  const role = ORG_ROLES.find((entry) => entry === value);
  return role ? { kind: "role", role } : DEFAULT_POLICY_APPROVER;
}

export function draftFromRule(rule: OrgPolicyRule | null): RuleDraft {
  return {
    connector: rule?.connector ?? "*",
    toolPattern: rule?.toolPattern ?? "",
    action: rule?.action ?? "require-approval",
    approver: approverChoice(rule?.approver ?? DEFAULT_POLICY_APPROVER),
    reason: rule?.reason ?? ""
  };
}

export function ruleFromDraft(draft: RuleDraft, id = newPolicyRuleId()): OrgPolicyRule {
  const reason = draft.reason.trim();
  return {
    id, connector: draft.connector, toolPattern: draft.toolPattern.trim(), action: draft.action,
    ...(draft.action === "require-approval" ? { approver: approverFrom(draft.approver) } : {}),
    ...(reason ? { reason } : {})
  };
}
