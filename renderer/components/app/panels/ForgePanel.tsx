import { resolveForgeWorkflowRunBadgeVariant } from "@/components/app/logic/forgeWorkflowRunUi";
import { ForgeDetailView } from "@/components/app/panels/forge-detail/ForgeDetailView";
import { ForgeOverviewError } from "@/components/app/panels/ForgeOverviewError";
import type { ForgePanelProps } from "@/components/app/types/component.types";
import { ForgeProviderIcon } from "@/components/app/views/ForgeProviderIcon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SidebarIconAction } from "@/components/app/panels/changes-panel/SidebarIconAction";
import { SidebarTabBar } from "@/components/app/panels/changes-panel/SidebarTabBar";
import type { SidebarTabItem } from "@/components/app/types/changesPanelSections.types";
import { cn } from "@/lib/utils";
import type {
  ForgeProvider,
  ForgeWorkflowRunSummary,
  ForgeWorkItemKind,
  ForgeWorkItemSummary
} from "@shared/appTypes";
import { Activity, CircleDot, ExternalLink, GitPullRequest, RefreshCcw } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

type ForgeListTab = "pull_requests" | "issues" | "actions";
type ForgeProviderTab = "github" | "gitlab";
type ForgeMergeRequestScopeTab = "project" | "global";
const ACTIONS_POLL_INTERVAL_MS = 15000;

function getWorkflowRunLabel(run: ForgeWorkflowRunSummary): string {
  if (run.conclusion) {
    return run.conclusion;
  }
  return run.status;
}

function getWorkflowRunBadgeVariant(run: ForgeWorkflowRunSummary): "success" | "warning" | "destructive" | "outline" {
  return resolveForgeWorkflowRunBadgeVariant(run.conclusion, run.status);
}

function isWorkflowRunActive(run: ForgeWorkflowRunSummary): boolean {
  const label = getWorkflowRunLabel(run).toLowerCase();
  return (
    label === "queued" ||
    label === "in_progress" ||
    label === "pending" ||
    label === "requested" ||
    label === "waiting" ||
    label === "running" ||
    label === "created" ||
    label === "preparing" ||
    label === "scheduled"
  );
}

function ActiveWorkflowRunBadge({ label }: { label: string }) {
  return (
    <Badge
      variant="warning"
      className="shrink-0 self-center capitalize"
      title={label}
      aria-label={label}
    >
      <span className="relative mr-1.5 inline-flex size-2 items-center justify-center">
        <span className="absolute inline-flex size-2 animate-ping rounded-full bg-amber-500/60 dark:bg-amber-300/70" />
        <span className="relative inline-flex size-2 rounded-full bg-amber-600 dark:bg-amber-300" />
      </span>
      {label}
    </Badge>
  );
}

function getForgeStateBadgeVariant(state: string): "success" | "warning" | "destructive" | "outline" {
  const normalized = state.toLowerCase();
  if (["open", "opened", "merged"].includes(normalized)) {
    return "success";
  }
  if (["draft", "reopened"].includes(normalized)) {
    return "warning";
  }
  if (["closed", "declined"].includes(normalized)) {
    return "destructive";
  }
  return "outline";
}

function formatForgeUpdatedAt(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "Unknown";
  }
  return date.toLocaleString();
}

function ForgeEmptyState({ children }: { children: ReactNode }) {
  return <p className="px-2 py-6 text-center text-xs text-muted-foreground">{children}</p>;
}

function formatForgeShortDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

function ForgeWorkItemList({
  items,
  kind,
  emptyLabel,
  onOpenItem,
  onOpenUrl
}: {
  items: ForgeWorkItemSummary[];
  kind?: ForgeWorkItemKind;
  emptyLabel: string;
  onOpenItem?: (kind: ForgeWorkItemKind, item: ForgeWorkItemSummary) => void;
  onOpenUrl?: (url: string) => void;
}) {
  if (!items.length) {
    return <ForgeEmptyState>{emptyLabel}</ForgeEmptyState>;
  }

  const monthFormatter = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" });
  const groupedItems = items.reduce<Array<{ monthKey: string; monthLabel: string; items: ForgeWorkItemSummary[] }>>((groups, item) => {
    const updatedAt = new Date(item.updatedAt);
    const monthKey = Number.isNaN(updatedAt.getTime())
      ? "unknown"
      : `${updatedAt.getUTCFullYear()}-${String(updatedAt.getUTCMonth() + 1).padStart(2, "0")}`;
    const monthLabel = Number.isNaN(updatedAt.getTime()) ? "Unknown Month" : monthFormatter.format(updatedAt);
    const existingGroup = groups.find((group) => group.monthKey === monthKey);
    if (existingGroup) {
      existingGroup.items.push(item);
      return groups;
    }
    groups.push({ monthKey, monthLabel, items: [item] });
    return groups;
  }, []);
  const ItemIcon = kind === "issue" ? CircleDot : GitPullRequest;

  return (
    <div className="space-y-3">
      {groupedItems.map((group) => (
        <section key={group.monthKey} aria-label={group.monthLabel}>
          <h4 className="px-2 pb-1 text-[10px] font-medium text-muted-foreground">{group.monthLabel}</h4>
          {group.items.map((item) => {
            const branches = item.sourceBranch || item.targetBranch ? `${item.sourceBranch || "?"} → ${item.targetBranch || "?"}` : null;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (kind && onOpenItem) {
                    onOpenItem(kind, item);
                    return;
                  }
                  onOpenUrl?.(item.webUrl);
                }}
                title={[`#${item.number} ${item.title}`, branches, `${item.author || "Unknown"} · ${item.state} · ${formatForgeUpdatedAt(item.updatedAt)}`].filter(Boolean).join("\n")}
                className="flex w-full min-w-0 items-start gap-3 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg bg-muted/70 text-muted-foreground">
                  <ItemIcon className="size-3.5" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-[11.5px] leading-snug">
                    <span className="text-muted-foreground">#{item.number}</span> {item.title}
                  </span>
                  <span className="block truncate text-[10px] text-muted-foreground">
                    {[branches ?? item.sourceRepository, item.author || "Unknown", formatForgeShortDate(item.updatedAt)].filter(Boolean).join(" · ")}
                  </span>
                </span>
                {item.state.toLowerCase() !== "open" && item.state.toLowerCase() !== "opened" ? (
                  <Badge variant={getForgeStateBadgeVariant(item.state)} className="mt-0.5 shrink-0 capitalize">{item.draft ? "draft" : item.state}</Badge>
                ) : item.draft ? <Badge variant="warning" className="mt-0.5 shrink-0">draft</Badge> : null}
              </button>
            );
          })}
        </section>
      ))}
    </div>
  );
}

function ForgeWorkflowRunList({
  provider,
  runs,
  onOpenRun
}: {
  provider: ForgeProvider;
  runs: ForgeWorkflowRunSummary[];
  onOpenRun: (run: ForgeWorkflowRunSummary) => void;
}) {
  if (!runs.length) {
    return <ForgeEmptyState>No recent {provider === "gitlab" ? "pipelines" : "workflow runs"}.</ForgeEmptyState>;
  }

  return (
    <div>
      {runs.map((run) => (
        <button
          key={run.id}
          type="button"
          onClick={() => onOpenRun(run)}
          className="flex w-full min-w-0 items-center gap-3 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-muted/70 text-muted-foreground">
            <Activity className="size-3.5" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[11.5px]">{run.name}</span>
            <span className="block truncate text-[10px] text-muted-foreground">
              {[run.branch, run.event, formatForgeShortDate(run.updatedAt)].filter(Boolean).join(" · ")}
            </span>
          </span>
          {isWorkflowRunActive(run) ? (
            <ActiveWorkflowRunBadge label={getWorkflowRunLabel(run).replace(/_/g, " ")} />
          ) : (
            <Badge variant={getWorkflowRunBadgeVariant(run)} className="shrink-0 capitalize">
              {getWorkflowRunLabel(run).replace(/_/g, " ")}
            </Badge>
          )}
        </button>
      ))}
    </div>
  );
}

export function ForgePanel(props: ForgePanelProps) {
  const {
    overview,
    isLoading,
    resolvedTheme,
    detail,
    detailLoading,
    detailErrorMessage,
    actionLoading,
    commentLoading,
    tools,
    onRefresh,
    onReconnect,
    onOpenUrl,
    onOpenInViewer,
    onOpenItem,
    onOpenWorkflowRun,
    onBackToList,
    onRefreshDetail,
    onAction,
    onCommentSubmit,
    onStartIssueThread,
    onSpawnReviewAgent
  } = props;
  const repo = overview?.repo ?? null;
  const provider = repo?.provider ?? "github";
  const [activeProviderTab, setActiveProviderTab] = useState<ForgeProviderTab>(repo?.provider ?? "github");
  const [activeListTab, setActiveListTab] = useState<ForgeListTab>("pull_requests");
  const [activeMergeRequestScopeTab, setActiveMergeRequestScopeTab] = useState<ForgeMergeRequestScopeTab>("project");
  const activeProviderHasDetectedRepo = repo?.provider === activeProviderTab;
  const gitlabUserMergeRequests = overview?.gitlabUserMergeRequests ?? [];
  const gitlabUserMergeRequestsErrorMessage = overview?.gitlabUserMergeRequestsErrorMessage ?? null;
  const prLabel = activeProviderTab === "gitlab" ? "Merge Requests" : "Pull Requests";
  const prTabLabel = activeProviderTab === "gitlab" ? "MRs" : "PRs";
  const issueLabel = "Issues";
  const runsTabLabel = activeProviderTab === "gitlab" ? "Pipelines" : "Actions";

  useEffect(() => {
    setActiveListTab("pull_requests");
    setActiveMergeRequestScopeTab("project");
  }, [repo?.fullName]);

  useEffect(() => {
    if (!repo) {
      return;
    }
    setActiveProviderTab(repo.provider);
  }, [repo?.fullName, repo?.provider]);

  useEffect(() => {
    if (activeProviderTab !== "gitlab") {
      setActiveMergeRequestScopeTab("project");
    }
  }, [activeProviderTab]);

  useEffect(() => {
    if (!repo || repo.provider !== activeProviderTab || detail || activeListTab !== "actions") {
      return;
    }

    const canPoll = (): boolean => document.visibilityState === "visible" && document.hasFocus();
    const poll = (): void => {
      if (!canPoll() || isLoading) {
        return;
      }
      onRefresh();
    };

    const intervalId = window.setInterval(poll, ACTIONS_POLL_INTERVAL_MS);
    const handleVisibilityChange = (): void => {
      if (canPoll()) {
        poll();
      }
    };
    const handleFocus = (): void => {
      poll();
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("focus", handleFocus);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("focus", handleFocus);
    };
  }, [activeListTab, activeProviderTab, detail, isLoading, onRefresh, repo]);

  if (detail || detailLoading || detailErrorMessage) {
    return (
      <ForgeDetailView
        expectedKind={activeListTab === "issues" ? "issue" : "pull_request"}
        detail={detail}
        detailLoading={detailLoading}
        detailErrorMessage={detailErrorMessage}
        actionLoading={actionLoading}
        commentLoading={commentLoading}
        resolvedTheme={resolvedTheme}
        tools={tools}
        onOpenUrl={onOpenUrl}
        onOpenInViewer={onOpenInViewer}
        onBackToList={onBackToList}
        onRefreshDetail={onRefreshDetail}
        onAction={onAction}
        onCommentSubmit={onCommentSubmit}
        onStartIssueThread={onStartIssueThread}
        onSpawnReviewAgent={onSpawnReviewAgent}
        repoFullName={repo?.fullName ?? null}
        repoProvider={provider}
      />
    );
  }

  const listTabs: SidebarTabItem<ForgeListTab>[] = [
    { id: "pull_requests", label: prTabLabel, Icon: GitPullRequest },
    { id: "issues", label: issueLabel, Icon: CircleDot },
    { id: "actions", label: runsTabLabel, Icon: Activity }
  ];

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex min-w-0 items-center gap-2 px-4 pb-2">
        <div className="min-w-0 flex-1">
          <p className="flex min-w-0 items-center gap-1.5 text-[11.5px] font-medium">
            {repo ? <ForgeProviderIcon provider={repo.provider} className="size-3.5 shrink-0" /> : null}
            <span className="truncate">{repo?.fullName || "No repository detected"}</span>
          </p>
          <p className="truncate text-[10px] text-muted-foreground">{repo ? repo.host : isLoading ? "Loading forge data…" : "Add a GitHub or GitLab remote to see activity."}</p>
        </div>
        {(["github", "gitlab"] as const).map((entry) => (
          <SidebarIconAction
            key={entry}
            label={entry === "github" ? "Show GitHub" : "Show GitLab"}
            icon={<ForgeProviderIcon provider={entry} className="size-3.5" />}
            pressed={activeProviderTab === entry}
            onClick={() => setActiveProviderTab(entry)}
          />
        ))}
        {repo ? <SidebarIconAction label="Open repository" icon={<ExternalLink className="size-3.5" aria-hidden="true" />} onClick={() => onOpenUrl(repo.webUrl)} /> : null}
        <SidebarIconAction label="Refresh" icon={<RefreshCcw className={cn("size-3.5", isLoading && "animate-spin")} aria-hidden="true" />} disabled={isLoading} onClick={onRefresh} />
      </div>
      {overview?.errorMessage ? (
        <ForgeOverviewError
          message={overview.errorMessage}
          reconnectProvider={overview.reconnectProvider}
          isLoading={isLoading}
          layout="sidebar"
          onRetry={onRefresh}
          onReconnect={onReconnect}
        />
      ) : null}

      <SidebarTabBar<ForgeListTab> ariaLabel="Forge lists" items={listTabs} active={activeListTab} onChange={setActiveListTab} />

      <div className="min-h-0 flex-1 overflow-y-auto px-2 py-3">
        {activeListTab === "pull_requests" ? (
          activeProviderTab === "gitlab" ? (
            <div className="space-y-2">
              <div className="flex gap-1 px-2">
                {(["project", "global"] as const).map((scope) => (
                  <Button
                    key={scope}
                    variant="ghost"
                    size="sm"
                    aria-pressed={activeMergeRequestScopeTab === scope}
                    className={cn("h-6 px-2 text-[10px] font-normal text-muted-foreground", activeMergeRequestScopeTab === scope && "bg-secondary text-foreground")}
                    onClick={() => setActiveMergeRequestScopeTab(scope)}
                  >
                    {scope === "project" ? "This project" : "Assigned to me"}
                  </Button>
                ))}
              </div>
              {activeMergeRequestScopeTab === "project" ? (
                activeProviderHasDetectedRepo ? (
                  <ForgeWorkItemList
                    items={overview?.pullRequests ?? []}
                    kind="pull_request"
                    emptyLabel="No open merge requests for this project."
                    onOpenItem={onOpenItem}
                  />
                ) : (
                  <ForgeEmptyState>No GitLab remote detected for this project.</ForgeEmptyState>
                )
              ) : (
                <>
                  {gitlabUserMergeRequestsErrorMessage ? (
                    <ForgeOverviewError
                      message={gitlabUserMergeRequestsErrorMessage}
                      reconnectProvider="gitlab"
                      isLoading={isLoading}
                      layout="sidebar"
                      onRetry={onRefresh}
                      onReconnect={onReconnect}
                    />
                  ) : null}
                  <ForgeWorkItemList
                    items={gitlabUserMergeRequests}
                    emptyLabel="No open merge requests for your GitLab user."
                    kind="pull_request"
                    onOpenItem={onOpenItem}
                  />
                </>
              )}
            </div>
          ) : activeProviderHasDetectedRepo ? (
            <ForgeWorkItemList
              items={overview?.pullRequests ?? []}
              kind="pull_request"
              emptyLabel={`No open ${prLabel.toLowerCase()}.`}
              onOpenItem={onOpenItem}
            />
          ) : (
            <ForgeEmptyState>No GitHub remote detected for this project.</ForgeEmptyState>
          )
        ) : activeListTab === "issues" ? (
          activeProviderHasDetectedRepo ? (
            <ForgeWorkItemList items={overview?.issues ?? []} kind="issue" emptyLabel="No open issues." onOpenItem={onOpenItem} />
          ) : (
            <ForgeEmptyState>No {activeProviderTab === "gitlab" ? "GitLab" : "GitHub"} remote detected for this project.</ForgeEmptyState>
          )
        ) : activeProviderHasDetectedRepo ? (
          <ForgeWorkflowRunList provider={provider} runs={overview?.workflowRuns ?? []} onOpenRun={onOpenWorkflowRun} />
        ) : (
          <ForgeEmptyState>No {activeProviderTab === "gitlab" ? "GitLab" : "GitHub"} remote detected for this project.</ForgeEmptyState>
        )}
      </div>
    </div>
  );
}

export { ForgeDetailView as ForgeDetailPanel } from "@/components/app/panels/forge-detail/ForgeDetailView";
