import type { OrgPolicyRule } from "./policies.types";

export interface PolicyRulePreset {
  readonly label: string;
  readonly rule: Omit<OrgPolicyRule, "id">;
}
