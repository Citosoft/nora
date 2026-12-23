import type { OrgPolicyConfig, OrgPolicyRule, UpdateOrgPolicyRequest } from "@shared/types/org-server/policies.types";
import { ORG_LIMITS } from "./constants";
import { samePolicyRule } from "./policyPresentation";

/**
 * Changes to one part of an org's policy. The server replaces the policy as a whole, so callers read the latest one
 * right before saving and build the update from it, which keeps what other admins have changed since.
 */
export function policyUpdate({ rules, approvalWebhook, usageMemberView }: OrgPolicyConfig): UpdateOrgPolicyRequest {
  return { rules, approvalWebhook, usageMemberView };
}

/** Adds `rule`, or replaces the one with its ID. A message says why it cannot be saved. */
export function withRule(latest: OrgPolicyConfig, rule: OrgPolicyRule): UpdateOrgPolicyRequest | string {
  if (latest.rules.some((entry) => entry.id !== rule.id && samePolicyRule(entry, rule))) return "There is already a rule for these tools with this outcome.";
  const exists = latest.rules.some((entry) => entry.id === rule.id);
  if (!exists && latest.rules.length >= ORG_LIMITS.policyMaxRules) return `An organisation can have up to ${ORG_LIMITS.policyMaxRules} rules. Delete one first.`;
  return { ...policyUpdate(latest), rules: exists ? latest.rules.map((entry) => entry.id === rule.id ? rule : entry) : [...latest.rules, rule] };
}

export function withoutRule(latest: OrgPolicyConfig, ruleId: string): UpdateOrgPolicyRequest {
  return { ...policyUpdate(latest), rules: latest.rules.filter((entry) => entry.id !== ruleId) };
}
