import { z } from "zod";
import { ORG_LIMITS } from "./constants";
import { orgRoleRank, orgRoleSchema } from "./roles";
import { noraUserIdSchema } from "./serverTokens";
import type { Approver } from "@shared/types/org-server/approvals.types";
import type { OrgMember } from "@shared/types/org-server/organizations.types";

/**
 * Shared approvals: a member's workflow pauses and asks a teammate (or anyone holding a role). The first valid
 * response wins. The org server never runs the workflow; it only routes the question and records the answer, which
 * the requesting desktop picks up to resume.
 */
export const approvalIdSchema = z.string().regex(/^apr_[A-Za-z0-9_-]{16,40}$/, "Invalid approval ID");

export const approverSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("user"), userId: noraUserIdSchema }).strict(),
  z.object({ kind: z.literal("role"), role: orgRoleSchema }).strict()
]);

/** Where the request came from, as opaque references the requesting desktop understands. */
export const approvalSourceSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("workflow"),
    workflowName: z.string().min(1).max(120),
    runId: z.string().min(1).max(128),
    stageId: z.string().min(1).max(128)
  }).strict(),
  z.object({
    kind: z.literal("connector-policy"),
    connectorName: z.string().min(1).max(120),
    toolName: z.string().min(1).max(160),
    conversationId: z.string().min(1).max(200).optional()
  }).strict()
]);

export const APPROVAL_STATUSES = ["pending", "approved", "rejected", "expired", "cancelled"] as const;
export const approvalStatusSchema = z.enum(APPROVAL_STATUSES);
export const approvalDecisionSchema = z.enum(["approved", "rejected"]);

const safeHttpUrlSchema = z.string().trim().min(1).max(ORG_LIMITS.approvalLinkUrlMaxLength).refine((value) => {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}, "Link URL must be a valid http or https URL");

/** Review material attached to an approval so approvers can read drafts, docs or links without local file access. */
export const approvalAttachmentSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("document"),
    title: z.string().trim().min(1).max(ORG_LIMITS.approvalAttachmentTitleMaxLength),
    content: z.string().max(ORG_LIMITS.approvalAttachmentContentMaxLength),
    path: z.string().trim().min(1).max(ORG_LIMITS.approvalAttachmentPathMaxLength).optional()
  }).strict(),
  z.object({
    kind: z.literal("link"),
    label: z.string().trim().min(1).max(ORG_LIMITS.approvalAttachmentTitleMaxLength),
    url: safeHttpUrlSchema
  }).strict()
]);

const approvalAttachmentsSchema = z.array(approvalAttachmentSchema).max(ORG_LIMITS.approvalMaxAttachments);

const timestampSchema = z.string().datetime();

/** Optional edited document content returned by an approver when choosing "Approve with edits". */
export const approvalDocumentEditSchema = z.object({
  path: z.string().trim().min(1).max(ORG_LIMITS.approvalAttachmentPathMaxLength),
  content: z.string().max(ORG_LIMITS.approvalAttachmentContentMaxLength)
}).strict();

const approvalDocumentEditsSchema = z.array(approvalDocumentEditSchema).max(ORG_LIMITS.approvalMaxAttachments);

export const approvalResponseSchema = z.object({
  decision: approvalDecisionSchema,
  comment: z.string().max(ORG_LIMITS.approvalCommentMaxLength),
  editedMessage: z.string().max(ORG_LIMITS.approvalMessageMaxLength).optional(),
  editedDocuments: approvalDocumentEditsSchema.optional(),
  respondedBy: noraUserIdSchema,
  respondedAt: timestampSchema
}).strict();

export const approvalSchema = z.object({
  id: approvalIdSchema,
  title: z.string().min(1).max(ORG_LIMITS.approvalTitleMaxLength),
  message: z.string().max(ORG_LIMITS.approvalMessageMaxLength),
  requestedBy: noraUserIdSchema,
  approver: approverSchema,
  source: approvalSourceSchema,
  attachments: approvalAttachmentsSchema.default([]),
  status: approvalStatusSchema,
  createdAt: timestampSchema,
  expiresAt: timestampSchema,
  response: approvalResponseSchema.nullable()
}).strict();

export const createApprovalRequestSchema = z.object({
  title: z.string().trim().min(1).max(ORG_LIMITS.approvalTitleMaxLength),
  message: z.string().trim().max(ORG_LIMITS.approvalMessageMaxLength).default(""),
  approver: approverSchema,
  source: approvalSourceSchema,
  attachments: approvalAttachmentsSchema.optional(),
  expiresInHours: z.number().int().min(1).max(ORG_LIMITS.approvalMaxLifetimeHours).default(72)
}).strict();

export const respondApprovalRequestSchema = z.object({
  decision: approvalDecisionSchema,
  comment: z.string().trim().max(ORG_LIMITS.approvalCommentMaxLength).default(""),
  editedMessage: z.string().max(ORG_LIMITS.approvalMessageMaxLength).optional(),
  editedDocuments: approvalDocumentEditsSchema.optional()
}).strict();

/** `for-me`: pending approvals the caller may answer. `mine`: approvals the caller requested. */
export const approvalListScopeSchema = z.enum(["for-me", "mine"]);
export const approvalEnvelopeSchema = z.object({ approval: approvalSchema }).strict();
export const listApprovalsResponseSchema = z.object({ approvals: z.array(approvalSchema).max(200) }).strict();

/** A role approver can be answered by anyone holding that role or a more senior one. */
export function canAnswerApproval(member: Pick<OrgMember, "userId" | "role">, approver: Approver): boolean {
  return approver.kind === "user" ? member.userId === approver.userId : orgRoleRank(member.role) <= orgRoleRank(approver.role);
}
