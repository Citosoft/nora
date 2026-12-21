import type { z } from "zod";
import type {
  orgApprovalWebhookSchema,
  orgPolicyActionSchema,
  orgPolicyConfigSchema,
  orgPolicyEnvelopeSchema,
  orgPolicyRuleSchema,
  updateOrgPolicyRequestSchema,
  usageMemberViewSchema
} from "@shared/org-server/policies";

export type OrgPolicyAction = z.infer<typeof orgPolicyActionSchema>;
export type UsageMemberView = z.infer<typeof usageMemberViewSchema>;
export type OrgPolicyRule = z.infer<typeof orgPolicyRuleSchema>;
export type OrgApprovalWebhook = z.infer<typeof orgApprovalWebhookSchema>;
export type OrgPolicyConfig = z.infer<typeof orgPolicyConfigSchema>;
export type UpdateOrgPolicyRequest = z.infer<typeof updateOrgPolicyRequestSchema>;
export type OrgPolicyEnvelope = z.infer<typeof orgPolicyEnvelopeSchema>;

export interface ConnectorPolicyTarget {
  readonly connectorGalleryId?: string | null;
  readonly connectorName: string;
  readonly serverName: string;
  readonly toolName: string;
}

export interface ConnectorPolicyEvaluation {
  readonly action: OrgPolicyAction;
  readonly rule: OrgPolicyRule | null;
}
