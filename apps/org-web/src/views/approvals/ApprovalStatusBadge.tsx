import type { ApprovalStatus } from "@shared/types/org-server/approvals.types";
import { APPROVAL_STATUS_LABELS } from "@/logic/approvalReview";

const TONES: Readonly<Record<ApprovalStatus, string>> = { pending: "badge", approved: "badge solid", rejected: "badge block", expired: "badge allow", cancelled: "badge allow" };

export function ApprovalStatusBadge({ status }: { readonly status: ApprovalStatus }) {
  return <span className={TONES[status]}>{APPROVAL_STATUS_LABELS[status]}</span>;
}
