import { useEffect, useState } from "react";
import { Check, ExternalLink, Eye, FileText, Pencil, RotateCcw, X } from "lucide-react";
import { MarkdownRenderer } from "@/components/app/shared/MarkdownRenderer";
import type { ApprovalRespondEdits, InboxOrgApprovalReviewDialogProps } from "@/components/app/types/inbox.types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ORG_LIMITS } from "@shared/org-server/constants";
import type { ApprovalAttachment, ApprovalDocumentEdit } from "@shared/types/org-server/approvals.types";

function isMarkdownPath(filePath: string | undefined, title: string): boolean {
  const name = (filePath ?? title).toLowerCase();
  return name.endsWith(".md") || name.endsWith(".mdx") || name.endsWith(".markdown") || !name.includes(".");
}

function linkHost(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

/** Spacious review modal for reading and optionally editing Markdown approval packets and attached documents before deciding. */
export function InboxOrgApprovalReviewDialog({
  open,
  item,
  initialDocumentIndex,
  comment,
  onCommentChange,
  submitting,
  responded,
  error,
  canRespond,
  onRespond,
  onOpenLink,
  onClose
}: InboxOrgApprovalReviewDialogProps) {
  const documents = item.attachments.filter((entry): entry is Extract<ApprovalAttachment, { kind: "document" }> => entry.kind === "document");
  const links = item.attachments.filter((entry): entry is Extract<ApprovalAttachment, { kind: "link" }> => entry.kind === "link");
  const [activeTab, setActiveTab] = useState<"summary" | number>(initialDocumentIndex ?? "summary");
  const [editing, setEditing] = useState(false);
  const [messageDraft, setMessageDraft] = useState(item.message);
  const [docDrafts, setDocDrafts] = useState<Record<string, string>>({});

  useEffect(() => {
    if (open) {
      setActiveTab(initialDocumentIndex ?? "summary");
      setEditing(false);
    }
  }, [open, initialDocumentIndex]);

  useEffect(() => {
    setMessageDraft(item.message);
    setDocDrafts({});
    setEditing(false);
  }, [item.id, item.message]);

  const activeDoc = typeof activeTab === "number" ? documents[activeTab] ?? null : null;
  const activeDocPath = activeDoc?.path ?? null;
  const activeDocContent = activeDoc
    ? (activeDocPath && activeDocPath in docDrafts ? docDrafts[activeDocPath] : activeDoc.content)
    : "";

  const summaryEdited = messageDraft !== item.message;
  const editedDocuments: ApprovalDocumentEdit[] = documents.flatMap((doc) => {
    if (!doc.path || !(doc.path in docDrafts)) return [];
    const next = docDrafts[doc.path];
    return next !== doc.content ? [{ path: doc.path, content: next }] : [];
  });
  const hasEdits = summaryEdited || editedDocuments.length > 0;
  const canEditCurrentTab = !responded && canRespond && (activeDoc === null || activeDocPath !== null);

  const buildEdits = (): ApprovalRespondEdits | undefined => {
    if (!hasEdits) return undefined;
    return {
      ...(summaryEdited ? { editedMessage: messageDraft } : {}),
      ...(editedDocuments.length > 0 ? { editedDocuments } : {})
    };
  };

  const resetCurrentTab = (): void => {
    if (activeDoc === null) {
      setMessageDraft(item.message);
    } else if (activeDocPath) {
      setDocDrafts((current) => {
        const next = { ...current };
        delete next[activeDocPath];
        return next;
      });
    }
  };

  const currentTabEdited = activeDoc === null
    ? summaryEdited
    : Boolean(activeDocPath && activeDocPath in docDrafts && docDrafts[activeDocPath] !== activeDoc.content);

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next && submitting === null) onClose(); }}>
      <DialogContent
        className="w-[min(860px,calc(100vw-2rem))]"
        headerTitle={
          <div className="flex flex-wrap items-center gap-2">
            <span className="truncate">{item.title}</span>
            <Badge variant="outline" className="h-5 px-1.5 text-[11px] font-normal">{item.orgName}</Badge>
          </div>
        }
        onClose={submitting === null ? onClose : undefined}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 px-6 pb-3 text-xs text-muted-foreground">
          <span>
            Requested by {item.requestedBy}{item.workflowName && !item.title.includes(item.workflowName) ? ` · ${item.workflowName}` : ""}
          </span>
          {canEditCurrentTab ? (
            <div className="flex items-center gap-1.5">
              {currentTabEdited ? (
                <Button type="button" variant="ghost" size="sm" className="h-7 gap-1 px-2 text-xs text-muted-foreground" onClick={resetCurrentTab}>
                  <RotateCcw className="size-3" aria-hidden="true" />
                  Reset
                </Button>
              ) : null}
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 gap-1.5 px-2.5 text-xs"
                onClick={() => setEditing((current) => !current)}
              >
                {editing ? <Eye className="size-3.5" aria-hidden="true" /> : <Pencil className="size-3.5" aria-hidden="true" />}
                {editing ? "Preview" : "Edit"}
              </Button>
            </div>
          ) : null}
        </div>

        {documents.length > 0 ? (
          <div role="tablist" aria-label="Approval review sections" className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-border/60 px-6 py-2">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "summary"}
              onClick={() => { setActiveTab("summary"); setEditing(false); }}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${activeTab === "summary" ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground"}`}
            >
              <span>Summary</span>
              {summaryEdited ? <span className="size-1.5 rounded-full bg-primary" aria-label="Edited" /> : null}
            </button>
            {documents.map((doc, index) => {
              const docEdited = Boolean(doc.path && doc.path in docDrafts && docDrafts[doc.path] !== doc.content);
              return (
                <button
                  key={`${doc.path ?? doc.title}-${index}`}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === index}
                  onClick={() => { setActiveTab(index); setEditing(false); }}
                  className={`inline-flex max-w-[220px] items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${activeTab === index ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground"}`}
                >
                  <FileText className="size-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{doc.title}</span>
                  {docEdited ? <span className="size-1.5 shrink-0 rounded-full bg-primary" aria-label="Edited" /> : null}
                </button>
              );
            })}
          </div>
        ) : null}

        <DialogBody className="space-y-4 pt-4">
          {links.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {links.map((link) => (
                <button
                  key={link.url}
                  type="button"
                  onClick={() => onOpenLink(link.url)}
                  className="inline-flex max-w-full items-center gap-1.5 rounded-md border bg-muted/40 px-2.5 py-1 text-xs text-foreground hover:bg-muted"
                >
                  <ExternalLink className="size-3 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <span className="truncate font-medium">{link.label}</span>
                  <span className="truncate text-muted-foreground">({linkHost(link.url)})</span>
                </button>
              ))}
            </div>
          ) : null}

          {activeDoc ? (
            <div className="space-y-2">
              {activeDoc.path ? (
                <p className="font-mono text-[11px] text-muted-foreground">
                  {activeDoc.path}{currentTabEdited ? " · Edited — changes will be written back on approval" : ""}
                </p>
              ) : null}
              {editing && activeDocPath ? (
                <Textarea
                  aria-label={`Edit ${activeDoc.title}`}
                  value={activeDocContent}
                  maxLength={ORG_LIMITS.approvalAttachmentContentMaxLength}
                  onChange={(event) => setDocDrafts((current) => ({ ...current, [activeDocPath]: event.target.value }))}
                  className="min-h-[320px] font-mono text-xs leading-6"
                />
              ) : isMarkdownPath(activeDoc.path, activeDoc.title) ? (
                <MarkdownRenderer allowHtml={false} onLinkClick={onOpenLink}>
                  {activeDocContent}
                </MarkdownRenderer>
              ) : (
                <pre className="max-w-full overflow-x-auto rounded-md border bg-muted/40 p-4 font-mono text-xs leading-6 text-foreground">
                  {activeDocContent}
                </pre>
              )}
            </div>
          ) : editing ? (
            <div className="space-y-2">
              <p className="text-xs text-muted-foreground">
                Edit the approved summary below. Your revised text will be passed forward when you approve.
              </p>
              <Textarea
                aria-label="Edit approval summary"
                value={messageDraft}
                maxLength={ORG_LIMITS.approvalMessageMaxLength}
                onChange={(event) => setMessageDraft(event.target.value)}
                className="min-h-[280px] font-mono text-xs leading-6"
              />
            </div>
          ) : messageDraft.trim() ? (
            <MarkdownRenderer allowHtml={false} onLinkClick={onOpenLink}>
              {messageDraft}
            </MarkdownRenderer>
          ) : (
            <p className="text-sm text-muted-foreground">No additional details were included with this request.</p>
          )}

          {error ? <p role="alert" className="text-xs text-destructive">{error}</p> : null}
        </DialogBody>

        <DialogFooter>
          {responded ? (
            <p role="status" className="mr-auto text-xs font-medium text-muted-foreground">
              {responded === "approved" ? "Approved. Notifying workflow…" : "Rejected. Sending back for rework…"}
            </p>
          ) : (
            <>
              <Input
                value={comment}
                onChange={(event) => onCommentChange(event.target.value)}
                placeholder="Add a note (optional)"
                aria-label="Approval comment"
                maxLength={ORG_LIMITS.approvalCommentMaxLength}
                disabled={submitting !== null || !canRespond}
                className="h-8 flex-1 text-xs"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 gap-1.5 text-xs"
                disabled={submitting !== null || !canRespond}
                onClick={() => void onRespond("rejected")}
              >
                <X className="size-3.5" aria-hidden="true" />
                {submitting === "rejected" ? "Rejecting…" : "Reject"}
              </Button>
              <Button
                type="button"
                size="sm"
                className="h-8 gap-1.5 text-xs"
                disabled={submitting !== null || !canRespond}
                onClick={() => void onRespond("approved", buildEdits())}
              >
                <Check className="size-3.5" aria-hidden="true" />
                {submitting === "approved" ? "Approving…" : hasEdits ? "Approve with edits" : "Approve"}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
