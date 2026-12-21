import { useState } from "react";
import { Check, ExternalLink, FileText, Maximize2, UserCheck, X } from "lucide-react";
import { noraSystemClient } from "@/components/app/clients/noraSystemClient";
import { useOptionalOrganizationPorts } from "@/components/app/hooks/useOrganizationPorts";
import { ThreadAge } from "@/components/app/panels/threads/ThreadAge";
import { MarkdownRenderer } from "@/components/app/shared/MarkdownRenderer";
import type { ApprovalRespondEdits, InboxOrgApprovalRowProps } from "@/components/app/types/inbox.types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ORG_LIMITS } from "@shared/org-server/constants";
import type { ApprovalAttachment, ApprovalDecision } from "@shared/types/org-server/approvals.types";
import { InboxItemMenu } from "./InboxItemMenu";
import { InboxOrgApprovalReviewDialog } from "./InboxOrgApprovalReviewDialog";

const LONG_MESSAGE_CHARS = 420;
const LONG_MESSAGE_LINES = 6;

function openSafeExternalUrl(url: string): void {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      void noraSystemClient.openExternalUrl(parsed.toString()).catch(() => undefined);
    }
  } catch {
    // Ignore malformed URLs.
  }
}

/** An organisation workflow approval answered directly from the Inbox, with Markdown and attachment review. */
export function InboxOrgApprovalRow({ item, now, actions }: InboxOrgApprovalRowProps) {
  const orgs = useOptionalOrganizationPorts();
  const [comment, setComment] = useState("");
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewDocIndex, setReviewDocIndex] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState<ApprovalDecision | null>(null);
  const [responded, setResponded] = useState<ApprovalDecision | null>(null);
  const [error, setError] = useState<string | null>(null);

  const trimmedMessage = item.message.trim();
  const documents = item.attachments.filter((entry): entry is Extract<ApprovalAttachment, { kind: "document" }> => entry.kind === "document");
  const links = item.attachments.filter((entry): entry is Extract<ApprovalAttachment, { kind: "link" }> => entry.kind === "link");
  const isLong = trimmedMessage.length > LONG_MESSAGE_CHARS || trimmedMessage.split("\n").length > LONG_MESSAGE_LINES;

  const openReview = (docIndex: number | null): void => {
    setReviewDocIndex(docIndex);
    setReviewOpen(true);
  };

  const respond = async (decision: ApprovalDecision, edits?: ApprovalRespondEdits): Promise<void> => {
    if (!orgs || submitting || responded) return;
    setSubmitting(decision);
    setError(null);
    const outcome = await orgs.run(item.server, {
      kind: "respond-approval",
      orgId: item.orgId,
      approvalId: item.approvalId,
      input: {
        decision,
        comment: comment.trim(),
        ...(decision === "approved" && edits?.editedMessage !== undefined ? { editedMessage: edits.editedMessage } : {}),
        ...(decision === "approved" && edits?.editedDocuments && edits.editedDocuments.length > 0 ? { editedDocuments: edits.editedDocuments } : {})
      }
    });
    setSubmitting(null);
    if (!outcome.ok) {
      setError(outcome.message);
      return;
    }
    setResponded(decision);
    setReviewOpen(false);
  };

  return (
    <li className="flex flex-col gap-2.5 px-3 py-3">
      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 flex size-[22px] shrink-0 items-center justify-center rounded-md bg-muted">
          <UserCheck className="size-3.5 text-foreground" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span data-inbox-row tabIndex={0} className="truncate text-[13px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              {item.title}
            </span>
            <Badge variant="outline" className="h-5 px-1.5 text-[10px] font-normal">{item.orgName}</Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            Requested by {item.requestedBy}{item.workflowName && !item.title.includes(item.workflowName) ? ` · ${item.workflowName}` : ""}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <ThreadAge updatedAt={item.occurredAt} now={Date.parse(now)} />
          <InboxItemMenu item={item} now={now} actions={actions} />
        </div>
      </div>

      {trimmedMessage ? (
        <div className="ml-[32px] space-y-1.5">
          <div className={`relative rounded-md border border-border/50 bg-muted/35 px-3 py-2.5 ${isLong ? "max-h-44 overflow-hidden" : ""}`}>
            <MarkdownRenderer
              allowHtml={false}
              onLinkClick={openSafeExternalUrl}
              className="text-xs [&_h1]:mt-2 [&_h1]:text-sm [&_h2]:mt-2 [&_h2]:text-xs [&_h3]:mt-2 [&_h3]:text-xs [&_h4]:mt-2 [&_h4]:text-xs [&_ol]:mt-1.5 [&_ol]:text-xs [&_ol]:leading-5 [&_p]:mt-1.5 [&_p]:text-xs [&_p]:leading-5 [&_pre]:mt-2 [&_pre]:px-2.5 [&_pre]:py-2 [&_ul]:mt-1.5 [&_ul]:text-xs [&_ul]:leading-5"
            >
              {trimmedMessage}
            </MarkdownRenderer>
            {isLong ? (
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-card via-card/70 to-transparent" />
            ) : null}
          </div>
          {isLong || documents.length > 0 ? (
            <button
              type="button"
              onClick={() => openReview(null)}
              className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
            >
              <Maximize2 className="size-3" aria-hidden="true" />
              Review full request
            </button>
          ) : null}
        </div>
      ) : null}

      {documents.length > 0 || links.length > 0 ? (
        <div className="ml-[32px] flex flex-wrap gap-1.5">
          {documents.map((doc, index) => (
            <button
              key={`${doc.path ?? doc.title}-${index}`}
              type="button"
              onClick={() => openReview(index)}
              className="inline-flex max-w-[260px] items-center gap-1.5 rounded-md border bg-background px-2 py-1 text-xs text-foreground hover:bg-muted/60"
              title={doc.path ?? doc.title}
            >
              <FileText className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span className="truncate font-medium">{doc.title}</span>
            </button>
          ))}
          {links.map((link) => (
            <button
              key={link.url}
              type="button"
              onClick={() => openSafeExternalUrl(link.url)}
              className="inline-flex max-w-[260px] items-center gap-1.5 rounded-md border bg-background px-2 py-1 text-xs text-foreground hover:bg-muted/60"
              title={link.url}
            >
              <ExternalLink className="size-3 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span className="truncate">{link.label}</span>
            </button>
          ))}
        </div>
      ) : null}

      {responded ? (
        <p role="status" className="ml-[32px] text-xs font-medium text-muted-foreground">
          {responded === "approved" ? "Approved. Notifying workflow…" : "Rejected. Sending back for rework…"}
        </p>
      ) : (
        <div className="ml-[32px] flex flex-wrap items-center gap-2">
          <Input
            value={comment}
            onChange={(event) => setComment(event.target.value)}
            placeholder="Add a note (optional)"
            aria-label="Approval comment"
            maxLength={ORG_LIMITS.approvalCommentMaxLength}
            disabled={submitting !== null || !orgs}
            className="h-8 min-w-[180px] flex-1 text-xs"
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 gap-1.5 text-xs"
            disabled={submitting !== null || !orgs}
            onClick={() => void respond("rejected")}
          >
            <X className="size-3.5" aria-hidden="true" />
            {submitting === "rejected" ? "Rejecting…" : "Reject"}
          </Button>
          <Button
            type="button"
            size="sm"
            className="h-8 gap-1.5 text-xs"
            disabled={submitting !== null || !orgs}
            onClick={() => void respond("approved")}
          >
            <Check className="size-3.5" aria-hidden="true" />
            {submitting === "approved" ? "Approving…" : "Approve"}
          </Button>
        </div>
      )}

      {error ? (
        <p role="alert" className="ml-[32px] text-xs text-destructive">{error}</p>
      ) : null}

      <InboxOrgApprovalReviewDialog
        open={reviewOpen}
        item={item}
        initialDocumentIndex={reviewDocIndex}
        comment={comment}
        onCommentChange={setComment}
        submitting={submitting}
        responded={responded}
        error={error}
        canRespond={orgs !== null}
        onRespond={respond}
        onOpenLink={openSafeExternalUrl}
        onClose={() => setReviewOpen(false)}
      />
    </li>
  );
}
