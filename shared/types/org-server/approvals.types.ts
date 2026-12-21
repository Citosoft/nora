import type { z } from "zod";
import type {
  approvalAttachmentSchema,
  approvalDecisionSchema,
  approvalDocumentEditSchema,
  approvalListScopeSchema,
  approvalSchema,
  approvalSourceSchema,
  approvalStatusSchema,
  approverSchema,
  createApprovalRequestSchema,
  respondApprovalRequestSchema
} from "@shared/org-server/approvals";

export type Approver = z.infer<typeof approverSchema>;
export type ApprovalSource = z.infer<typeof approvalSourceSchema>;
export type ApprovalAttachment = z.infer<typeof approvalAttachmentSchema>;
export type ApprovalDocumentEdit = z.infer<typeof approvalDocumentEditSchema>;
export type ApprovalStatus = z.infer<typeof approvalStatusSchema>;
export type ApprovalDecision = z.infer<typeof approvalDecisionSchema>;
export type Approval = z.infer<typeof approvalSchema>;
export type CreateApprovalRequest = z.infer<typeof createApprovalRequestSchema>;
export type RespondApprovalRequest = z.infer<typeof respondApprovalRequestSchema>;
export type ApprovalListScope = z.infer<typeof approvalListScopeSchema>;
