import type { OrgMember } from "@shared/types/org-server/organizations.types";
import type { OrgPolicyAction, OrgPolicyConfig, OrgPolicyRule, PolicyChange } from "@shared/types/org-server/policies.types";
import type { LoadState } from "./loadState.types";

export interface OrgPolicy {
  readonly state: LoadState<OrgPolicyConfig>;
  readonly reload: () => void;
  readonly busy: boolean;
  readonly error: string | null;
  readonly setError: (message: string | null) => void;
  /** Resolves true when saved. */
  readonly change: (build: PolicyChange) => Promise<boolean>;
}

/** `role:<role>` or `user:<id>`, so roles and people share one select. */
export type ApproverChoice = `role:${string}` | `user:${string}`;

export interface RuleDraft {
  readonly connector: string;
  readonly toolPattern: string;
  readonly action: OrgPolicyAction;
  readonly approver: ApproverChoice;
  readonly reason: string;
}

export interface RuleDialogProps {
  /** Null adds a new rule. */
  readonly rule: OrgPolicyRule | null;
  readonly members: readonly OrgMember[];
  readonly busy: boolean;
  readonly error: string | null;
  readonly onSave: (rule: OrgPolicyRule) => void;
  readonly onClose: () => void;
}

export interface RulesSectionProps {
  readonly policy: OrgPolicyConfig;
  readonly members: readonly OrgMember[];
  readonly canManage: boolean;
  readonly controls: OrgPolicy;
}

export type WebhookSectionProps = Pick<RulesSectionProps, "policy" | "controls">;

/** Which rule dialog is open. */
export type OpenRule =
  | { readonly kind: "edit"; readonly rule: OrgPolicyRule | null }
  | { readonly kind: "delete"; readonly rule: OrgPolicyRule };
