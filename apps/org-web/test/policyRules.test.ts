import { describe, expect, it } from "vitest";
import type { OrgPolicyConfig } from "@shared/types/org-server/policies.types";
import { withoutRule, withRule } from "@shared/org-server/policyChanges";
import { draftFromRule, ruleFromDraft } from "@/logic/policyRules";

const send = { id: "rule_a", connector: "gmail", toolPattern: "*send*", action: "require-approval", approver: { kind: "user", userId: "user_ada" }, reason: "Check first" } as const;
const latest: OrgPolicyConfig = { rules: [send], approvalWebhook: { url: "https://hooks.example.com/x", enabled: true }, usageMemberView: "named", updatedAt: null };

describe("policy rules", () => {
  it("survive being opened and saved unchanged", () => {
    expect(ruleFromDraft(draftFromRule(send), send.id)).toEqual(send);
  });

  it("drop the approver when nothing needs approving", () => {
    expect(ruleFromDraft({ ...draftFromRule(send), action: "block", reason: " " }, "rule_a")).toEqual({ id: "rule_a", connector: "gmail", toolPattern: "*send*", action: "block" });
  });

  it("change one rule and keep everything else in the latest policy", () => {
    const added = withRule(latest, { ...send, id: "rule_b", action: "block" });
    expect(added).toMatchObject({ rules: [{ id: "rule_a" }, { id: "rule_b" }], approvalWebhook: latest.approvalWebhook, usageMemberView: "named" });
    expect(withRule(latest, { ...send, reason: "New" })).toMatchObject({ rules: [{ id: "rule_a", reason: "New" }] });
    expect(withoutRule(latest, "rule_a")).toMatchObject({ rules: [], approvalWebhook: latest.approvalWebhook });
  });

  it("refuse duplicates and more than the limit", () => {
    expect(withRule(latest, { ...send, id: "rule_b" })).toMatch(/already a rule/);
    const full = { ...latest, rules: Array.from({ length: 100 }, (_, index) => ({ ...send, id: `rule_${index}`, toolPattern: `t${index}` })) };
    expect(withRule(full, { ...send, id: "rule_new" })).toMatch(/up to 100/);
  });
});
