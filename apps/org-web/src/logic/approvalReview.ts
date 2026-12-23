import { ORG_LIMITS } from "@shared/org-server/constants";
import type { Approval, ApprovalStatus, RespondApprovalRequest } from "@shared/types/org-server/approvals.types";
import type { ReviewDrafts, ReviewSection } from "@/types/approvals.types";

export const APPROVAL_STATUS_LABELS: Readonly<Record<ApprovalStatus, string>> = {
  pending: "Waiting",
  approved: "Approved",
  rejected: "Rejected",
  expired: "Expired",
  cancelled: "Cancelled"
};

const MESSAGE_KEY = "message";

/** The server marks overdue requests as expired on a schedule, so one can still say pending just after its time. */
export function currentApprovalStatus(approval: Approval, now: number): ApprovalStatus {
  return approval.status === "pending" && Date.parse(approval.expiresAt) <= now ? "expired" : approval.status;
}

export function approvalSourceLabel(approval: Approval): string {
  const { source } = approval;
  return source.kind === "workflow" ? `${source.workflowName} workflow` : `${source.toolName} in ${source.connectorName}`;
}

/** Names without an extension are drafts written in Nora, which are Markdown. */
export function isMarkdownDocument(name: string): boolean {
  return /\.(md|mdx|markdown)$/i.test(name) || !name.includes(".");
}

export function reviewSections(approval: Approval): readonly ReviewSection[] {
  const documents = approval.attachments.flatMap((attachment, index): ReviewSection[] => attachment.kind !== "document" ? [] : [{
    key: `document-${index}`,
    title: attachment.title,
    content: attachment.content,
    answeredContent: approval.response?.editedDocuments?.find((edit) => edit.path === attachment.path)?.content ?? null,
    path: attachment.path ?? null,
    canEdit: attachment.path !== undefined,
    isMarkdown: isMarkdownDocument(attachment.path ?? attachment.title),
    maxLength: ORG_LIMITS.approvalAttachmentContentMaxLength
  }]);
  if (approval.message === "" && documents.length > 0) return documents;
  return [{
    key: MESSAGE_KEY,
    title: "Request",
    content: approval.message,
    answeredContent: approval.response?.editedMessage ?? null,
    path: null,
    canEdit: true,
    isMarkdown: true,
    maxLength: ORG_LIMITS.approvalMessageMaxLength
  }, ...documents];
}

/** Only what really changed is sent, so an untouched document is never reported as edited. */
export function reviewEdits(sections: readonly ReviewSection[], drafts: ReviewDrafts): Pick<RespondApprovalRequest, "editedMessage" | "editedDocuments"> {
  const changed = sections.flatMap((section) => {
    const text = drafts[section.key];
    return !section.canEdit || text === undefined || text === section.content ? [] : [{ section, text }];
  });
  const message = changed.find(({ section }) => section.key === MESSAGE_KEY);
  const documents = changed.flatMap(({ section, text }) => section.path === null ? [] : [{ path: section.path, content: text }]);
  return { ...(message ? { editedMessage: message.text } : {}), ...(documents.length > 0 ? { editedDocuments: documents } : {}) };
}
