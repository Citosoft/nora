import { useState } from "react";
import { LoaderCircle, MessageSquarePlus } from "lucide-react";
import { resolveForgeDetailProvider } from "@/components/app/logic/forge-items/detail";
import { useOptionalSessionCenterPorts } from "@/components/app/hooks/useSessionCenterPorts";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";
import { ForgeDetailDocumentHeader } from "@/components/app/panels/forge-detail/ForgeDetailDocumentHeader";
import { ForgeDetailHeader } from "@/components/app/panels/forge-detail/ForgeDetailHeader";
import { ForgeDiscussion } from "@/components/app/panels/forge-detail/ForgeDiscussion";
import { MarkdownRenderer } from "@/components/app/shared/MarkdownRenderer";
import type { IssueDetailPanelProps } from "@/components/app/types/forge-items/issue.types";
import { Button } from "@/components/ui/button";

export function IssueDetailPanel({
  detail,
  detailLoading,
  detailErrorMessage,
  actionLoading,
  commentLoading,
  repoFullName,
  repoProvider = "github",
  onBackToList,
  onRefreshDetail,
  onOpenUrl,
  onAction,
  onCommentSubmit,
  onStartIssueThread
}: IssueDetailPanelProps) {
  const openProviderSettings = useOptionalSessionCenterPorts()?.providerSetup.openProviderSettings;
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const provider = resolveForgeDetailProvider(detail, repoProvider);
  const busy = detailLoading || actionLoading;

  const start = async (): Promise<void> => {
    if (starting) return;
    setStarting(true);
    setStartError(null);
    try {
      await onStartIssueThread();
    } catch (cause) {
      setStartError(readIpcErrorMessage(cause, "Unable to start the fix thread."));
    } finally {
      setStarting(false);
    }
  };

  return (
    <section aria-label={`Issue #${detail.item.number}`} className="flex h-full min-h-0 flex-col bg-background">
      <ForgeDetailHeader
        backLabel="Issues"
        repoLabel={repoFullName || detail.item.sourceRepository || "Repository issue"}
        provider={provider}
        webUrl={detail.item.webUrl}
        loading={detailLoading}
        disabled={actionLoading}
        onBack={onBackToList}
        onRefresh={onRefreshDetail}
        onOpenUrl={onOpenUrl}
        actions={
          <>
            {detail.canClose && (
              <Button type="button" variant="ghost" size="sm" className="h-8 text-xs" disabled={busy} onClick={() => onAction("close")}>
                Close issue
              </Button>
            )}
            {detail.canReopen && (
              <Button type="button" variant="ghost" size="sm" className="h-8 text-xs" disabled={busy} onClick={() => onAction("reopen")}>
                Reopen issue
              </Button>
            )}
          </>
        }
      />

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-5xl space-y-8 px-5 py-7 sm:px-8 sm:py-9">
          {detailErrorMessage && <p role="alert" className="text-sm text-destructive">{detailErrorMessage}</p>}

          <ForgeDetailDocumentHeader detail={detail} provider={provider} />

          <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border/60 bg-muted/20 px-4 py-3.5 sm:px-5">
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-medium text-foreground">Work on this issue</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Start a thread preloaded with this issue and its discussion so an agent can investigate and implement a fix.
              </p>
            </div>
            <Button type="button" size="sm" disabled={busy || starting} onClick={() => void start()}>
              {starting ? (
                <LoaderCircle className="size-3.5 motion-safe:animate-spin" aria-hidden="true" />
              ) : (
                <MessageSquarePlus className="size-3.5" aria-hidden="true" />
              )}
              <span>{starting ? "Starting thread…" : "Start fix thread"}</span>
            </Button>
            {startError && (
              <div role="alert" className="flex w-full flex-wrap items-center justify-between gap-2 text-xs text-destructive">
                <p className="min-w-0 flex-1">{startError}</p>
                {openProviderSettings && (
                  <Button type="button" size="sm" variant="outline" className="h-7 shrink-0 text-xs text-foreground" onClick={openProviderSettings}>
                    Open Providers
                  </Button>
                )}
              </div>
            )}
          </div>

          <section aria-label="Issue description" className="border-b border-border/60 pb-8">
            {detail.body.trim() ? (
              <MarkdownRenderer allowHtml className="break-words text-sm leading-6 text-foreground/90">
                {detail.body}
              </MarkdownRenderer>
            ) : (
              <p className="text-sm text-muted-foreground">No description provided.</p>
            )}
          </section>

          <ForgeDiscussion
            itemId={detail.item.id}
            comments={detail.comments}
            commentLoading={commentLoading}
            ariaLabel="Issue discussion"
            onCommentSubmit={onCommentSubmit}
          />
        </div>
      </div>
    </section>
  );
}
