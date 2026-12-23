import type { OrgServerClient } from "@shared/types/org-server/client.types";
import type { Approval, ApprovalListScope } from "@shared/types/org-server/approvals.types";
import type { OrgDetail, OrgMember } from "@shared/types/org-server/organizations.types";
import type { Navigate } from "./route.types";

/** One thing to read in a request: its message, or an attached document. */
export interface ReviewSection {
  readonly key: string;
  readonly title: string;
  readonly content: string;
  /** What the approver sent back in its place, once answered with edits. */
  readonly answeredContent: string | null;
  /** The document's path; null for the message and for documents that cannot be sent back. */
  readonly path: string | null;
  readonly canEdit: boolean;
  readonly isMarkdown: boolean;
  readonly maxLength: number;
}

/** Edited text by section key. Sections that were never touched are absent. */
export type ReviewDrafts = Readonly<Record<string, string>>;

export interface ApprovalPageProps {
  readonly client: OrgServerClient;
  readonly detail: OrgDetail;
  readonly navigate: Navigate;
}

export interface ApprovalListProps extends ApprovalPageProps {
  readonly scope: ApprovalListScope;
}

export interface ApprovalDetailProps extends ApprovalPageProps {
  readonly approvalId: string;
}

export interface ReviewSectionPanelProps {
  readonly section: ReviewSection;
  /** Null when the viewer cannot change it. */
  readonly draft: string | null;
  readonly disabled: boolean;
  readonly onChange: (text: string) => void;
}

export interface ApprovalReviewProps {
  readonly client: OrgServerClient;
  readonly orgId: string;
  readonly approval: Approval;
  readonly members: readonly OrgMember[];
  readonly canAnswer: boolean;
  readonly onAnswered: () => void;
}
