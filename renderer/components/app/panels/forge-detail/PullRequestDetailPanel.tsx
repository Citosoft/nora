import { useEffect, useMemo, useState } from "react";
import { FileDiff, GitMerge, ListTree } from "lucide-react";
import { isAgentToolAvailable } from "@shared/agentToolState";
import { summarizeForgeDiffStats } from "@/components/app/logic/forge-items/detail";
import { splitForgeComments } from "@/components/app/logic/forgePanelDiff";
import { getForgeReviewCommentSelections } from "@/components/app/logic/forgeReviewHandoff";
import { ForgeChangedFile } from "@/components/app/panels/ForgeChangedFile";
import { ForgeChangedFilesTree } from "@/components/app/panels/ForgeChangedFilesTree";
import { MarkdownRenderer } from "@/components/app/shared/MarkdownRenderer";
import type { PullRequestDetailPanelProps } from "@/components/app/types/forge-items/detail.types";
import type { ForgeReviewAgentTargetMode } from "@/components/app/types/forgeReviewHandoff.types";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ForgeDetailDocumentHeader } from "./ForgeDetailDocumentHeader";
import { ForgeDetailHeader } from "./ForgeDetailHeader";
import { ForgeDiscussion } from "./ForgeDiscussion";
import { ForgeReviewHandoffPopover } from "./ForgeReviewHandoffPopover";

type PullRequestDetailTab = "overview" | "files";

/** v2 Pull / Merge Request detail view with slim chrome header, centered Overview, and dedicated Files diff tab. */
export function PullRequestDetailPanel({
  detail,
  detailLoading,
  detailErrorMessage,
  actionLoading,
  commentLoading,
  resolvedTheme,
  tools,
  provider,
  repoFullName = null,
  onOpenUrl,
  onOpenInViewer,
  onBackToList,
  onRefreshDetail,
  onAction,
  onCommentSubmit,
  onSpawnReviewAgent
}: PullRequestDetailPanelProps) {
  const [activeTab, setActiveTab] = useState<PullRequestDetailTab>("overview");
  const [reviewAgentTargetMode, setReviewAgentTargetMode] = useState<ForgeReviewAgentTargetMode>("new-worktree");
  const [isChangedFilesTreeOpen, setIsChangedFilesTreeOpen] = useState(false);
  const [expandedChangeIds, setExpandedChangeIds] = useState<ReadonlySet<string>>(() => new Set());
  const [scrollTargetChangeId, setScrollTargetChangeId] = useState<string | null>(null);

  const availableTools = useMemo(() => tools.filter((tool) => isAgentToolAvailable(tool)), [tools]);
  const { topLevelComments, inlineCommentsByKey } = useMemo(
    () => splitForgeComments(detail.comments),
    [detail.comments]
  );
  const reviewCommentSelections = useMemo(() => getForgeReviewCommentSelections(detail), [detail]);
  const [selectedReviewCommentIds, setSelectedReviewCommentIds] = useState<string[]>(() =>
    reviewCommentSelections.map((comment) => comment.commentId)
  );
  const diffSummary = useMemo(() => summarizeForgeDiffStats(detail.changes), [detail.changes]);

  useEffect(() => {
    setActiveTab("overview");
    setReviewAgentTargetMode("new-worktree");
    setIsChangedFilesTreeOpen(false);
    setExpandedChangeIds(new Set(detail.changes.length <= 3 ? detail.changes.map((change) => change.id) : []));
    setScrollTargetChangeId(null);
  }, [detail.item.id, detail.changes.length]);

  useEffect(() => {
    setSelectedReviewCommentIds(reviewCommentSelections.map((comment) => comment.commentId));
  }, [reviewCommentSelections]);

  useEffect(() => {
    if (!scrollTargetChangeId || activeTab !== "files") return;
    const element = document.getElementById(`forge-change-${scrollTargetChangeId}`);
    if (element) {
      element.scrollIntoView({ behavior: "smooth", block: "start" });
      setScrollTargetChangeId(null);
    }
  }, [activeTab, scrollTargetChangeId]);

  const busy = detailLoading || actionLoading;
  const backLabel = provider === "gitlab" ? "Merge requests" : "Pull requests";
  const canOpenInViewer = Boolean(onOpenInViewer && repoFullName && detail.item.sourceRepository === repoFullName);
  const selectedChangePath = scrollTargetChangeId
    ? detail.changes.find((change) => change.id === scrollTargetChangeId)?.path ?? null
    : null;
  const allExpanded = detail.changes.length > 0 && expandedChangeIds.size === detail.changes.length;

  const toggleChange = (changeId: string): void => {
    setExpandedChangeIds((current) => {
      const next = new Set(current);
      if (!next.delete(changeId)) next.add(changeId);
      return next;
    });
  };

  return (
    <section
      aria-label={`${provider === "gitlab" ? "Merge request !" : "Pull request #"}${detail.item.number}`}
      className="flex h-full min-h-0 flex-col bg-background"
    >
      <ForgeDetailHeader
        backLabel={backLabel}
        repoLabel={repoFullName || detail.item.sourceRepository || backLabel}
        provider={provider}
        webUrl={detail.item.webUrl}
        loading={detailLoading}
        disabled={actionLoading}
        onBack={onBackToList}
        onRefresh={onRefreshDetail}
        onOpenUrl={onOpenUrl}
        actions={
          <>
            <ForgeReviewHandoffPopover
              selections={reviewCommentSelections}
              selectedIds={selectedReviewCommentIds}
              onSelectedIdsChange={setSelectedReviewCommentIds}
              targetMode={reviewAgentTargetMode}
              onTargetModeChange={setReviewAgentTargetMode}
              availableTools={availableTools}
              disabled={busy || commentLoading}
              onSpawnReviewAgent={onSpawnReviewAgent}
            />
            {canOpenInViewer && onOpenInViewer && (
              <Button type="button" variant="ghost" size="sm" className="h-8 gap-1.5 text-xs" onClick={onOpenInViewer}>
                <FileDiff className="size-3.5" aria-hidden="true" />
                Viewer
              </Button>
            )}
            {detail.canClose && (
              <Button type="button" variant="ghost" size="sm" className="h-8 text-xs" disabled={busy} onClick={() => onAction("close")}>
                Close
              </Button>
            )}
            {detail.canReopen && (
              <Button type="button" variant="ghost" size="sm" className="h-8 text-xs" disabled={busy} onClick={() => onAction("reopen")}>
                Reopen
              </Button>
            )}
            {detail.canMerge && (
              <Button type="button" variant="default" size="sm" className="h-8 gap-1.5 text-xs" disabled={busy} onClick={() => onAction("merge")}>
                <GitMerge className="size-3.5" aria-hidden="true" />
                Merge
              </Button>
            )}
          </>
        }
      />

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-5xl space-y-6 px-5 py-7 sm:px-8 sm:py-9">
          {detailErrorMessage && <p role="alert" className="text-sm text-destructive">{detailErrorMessage}</p>}

          <ForgeDetailDocumentHeader detail={detail} provider={provider} diffSummary={diffSummary} />

          <Tabs
            value={activeTab}
            onValueChange={(value) => {
              if (value === "overview" || value === "files") setActiveTab(value);
            }}
            className="space-y-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-3">
              <TabsList>
                <TabsTrigger value="overview">
                  Overview
                  {topLevelComments.length > 0 && (
                    <span className="tabular-nums opacity-70">{topLevelComments.length}</span>
                  )}
                </TabsTrigger>
                <TabsTrigger value="files">
                  Files
                  <span className="tabular-nums opacity-70">{detail.changes.length}</span>
                </TabsTrigger>
              </TabsList>

              {activeTab === "files" && detail.changes.length > 0 && (
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-8 text-xs text-muted-foreground hover:text-foreground"
                    onClick={() =>
                      setExpandedChangeIds(allExpanded ? new Set() : new Set(detail.changes.map((change) => change.id)))
                    }
                  >
                    {allExpanded ? "Collapse all" : "Expand all"}
                  </Button>
                  <Popover open={isChangedFilesTreeOpen} onOpenChange={setIsChangedFilesTreeOpen}>
                    <PopoverTrigger asChild>
                      <Button
                        type="button"
                        variant={isChangedFilesTreeOpen ? "secondary" : "outline"}
                        size="sm"
                        className="h-8 gap-1.5 text-xs"
                      >
                        <ListTree className="size-3.5" aria-hidden="true" />
                        <span>Jump to file</span>
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent align="end" side="bottom" sideOffset={8} className="w-[min(22rem,calc(100vw-2rem))] p-0">
                      <ForgeChangedFilesTree
                        changes={detail.changes}
                        selectedChangePath={selectedChangePath}
                        onSelectChange={(changePath) => {
                          const selectedChange = detail.changes.find((change) => change.path === changePath);
                          if (selectedChange) {
                            setExpandedChangeIds((current) => new Set([...current, selectedChange.id]));
                            setScrollTargetChangeId(selectedChange.id);
                            setIsChangedFilesTreeOpen(false);
                          }
                        }}
                        onClose={() => setIsChangedFilesTreeOpen(false)}
                      />
                    </PopoverContent>
                  </Popover>
                </div>
              )}
            </div>

            <TabsContent value="overview" className="space-y-8">
              <section aria-label="Description" className="border-b border-border/60 pb-8">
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
                comments={topLevelComments}
                commentLoading={commentLoading}
                ariaLabel={`${backLabel} discussion`}
                onCommentSubmit={onCommentSubmit}
              />
            </TabsContent>

            <TabsContent value="files" className="space-y-3">
              {detail.changes.length > 0 ? (
                detail.changes.map((change) => (
                  <ForgeChangedFile
                    key={change.id}
                    change={change}
                    commentsByLine={inlineCommentsByKey}
                    expanded={expandedChangeIds.has(change.id)}
                    supportsInlineComments={detail.capabilities.supportsInlineComments}
                    commentLoading={commentLoading}
                    resolvedTheme={resolvedTheme}
                    onToggle={() => toggleChange(change.id)}
                    onCommentSubmit={onCommentSubmit}
                  />
                ))
              ) : (
                <p className="py-6 text-sm text-muted-foreground">No changed files available.</p>
              )}
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </section>
  );
}
