import { ExternalLink } from "lucide-react";
import { useMemo, useState } from "react";
import { OrgServerError } from "@shared/org-server/clientErrors";
import { ORG_LIMITS } from "@shared/org-server/constants";
import { resolveMemberName } from "@shared/org-server/memberPresentation";
import { approverLabel } from "@shared/org-server/policyPresentation";
import type { ApprovalDecision } from "@shared/types/org-server/approvals.types";
import { FactList } from "@/components/FactList";
import { useToaster } from "@/context/toasts";
import { useOrgAction } from "@/hooks/useOrgAction";
import { currentApprovalStatus, reviewEdits, reviewSections } from "@/logic/approvalReview";
import { formatDateTime } from "@/logic/dates";
import type { ApprovalReviewProps, ReviewDrafts } from "@/types/approvals.types";
import type { Fact } from "@/types/ui.types";
import { ApprovalStatusBadge } from "./ApprovalStatusBadge";
import { ReviewSectionPanel } from "./ReviewSectionPanel";

/** Everything the request contains, beside the decision. */
export function ApprovalReview({ client, orgId, approval, members, canAnswer, onAnswered }: ApprovalReviewProps) {
  const { notify } = useToaster();
  const { busy, error, perform } = useOrgAction();
  const [drafts, setDrafts] = useState<ReviewDrafts>({});
  const [comment, setComment] = useState("");
  const sections = useMemo(() => reviewSections(approval), [approval]);
  const edits = reviewEdits(sections, drafts);
  const edited = edits.editedMessage !== undefined || edits.editedDocuments !== undefined;
  const links = approval.attachments.flatMap((attachment) => attachment.kind === "link" ? [attachment] : []);
  const { response } = approval;

  const respond = async (decision: ApprovalDecision): Promise<void> => {
    const input = { decision, comment: comment.trim(), ...(decision === "approved" ? edits : {}) };
    const saved = await perform(async (signal) => {
      try {
        await client.run({ kind: "respond-approval", orgId, approvalId: approval.id, input }, signal);
      } catch (failure) {
        // Someone else answered first or it ran out of time: show how it ended.
        if (failure instanceof OrgServerError && failure.code === "conflict") onAnswered();
        throw failure;
      }
    });
    if (!saved) return;
    notify(decision === "approved" ? "Approved" : "Rejected");
    onAnswered();
  };

  const facts: readonly Fact[] = [
    { label: "Status", value: <ApprovalStatusBadge status={currentApprovalStatus(approval, Date.now())} /> },
    { label: "Approver", value: approverLabel(approval.approver, members) },
    { label: "Sent", value: formatDateTime(approval.createdAt) },
    ...(response === null
      ? [{ label: "Expires", value: formatDateTime(approval.expiresAt) }]
      : [{ label: "Answered by", value: resolveMemberName(response.respondedBy, members) }, { label: "Answered", value: formatDateTime(response.respondedAt) }]),
    ...(response?.comment ? [{ label: "Comment", value: <span className="comment">{response.comment}</span> }] : [])
  ];

  return (
    <div className="review">
      <div className="review-content">
        {sections.map((section) => (
          <ReviewSectionPanel key={section.key} section={section} draft={canAnswer && section.canEdit ? drafts[section.key] ?? section.content : null} disabled={busy}
            onChange={(text) => setDrafts((current) => ({ ...current, [section.key]: text }))} />
        ))}
        {links.length > 0 && (
          <section className="panel" aria-label="Links">
            <header><h2>Links</h2></header>
            <ul className="link-list">{links.map((link, index) => (
              <li key={index}><a href={link.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={15} aria-hidden="true" /><span className="two-lines"><strong>{link.label}</strong><small>{new URL(link.url).host}</small></span></a></li>
            ))}</ul>
          </section>
        )}
      </div>
      <aside className="review-side">
        <FactList facts={facts} />
        {error && <p className="error" role="alert">{error}</p>}
        {canAnswer && (
          <form className="stack" onSubmit={(event) => { event.preventDefault(); void respond("approved"); }}>
            <label className="field">Comment (optional)
              <textarea className="input textarea" rows={3} maxLength={ORG_LIMITS.approvalCommentMaxLength} value={comment} disabled={busy} onChange={(event) => setComment(event.target.value)} />
            </label>
            {edited && <small>Your edits are sent only if you approve.</small>}
            <div className="review-actions">
              <button type="submit" className="button primary" disabled={busy}>{edited ? "Approve with edits" : "Approve"}</button>
              <button type="button" className="button danger-outline" disabled={busy} onClick={() => void respond("rejected")}>Reject</button>
            </div>
          </form>
        )}
      </aside>
    </div>
  );
}
