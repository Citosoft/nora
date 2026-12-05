import { useMemo } from "react";
import { Activity, ArrowUpRight, CircleDot, GitBranch, GitPullRequest, KanbanSquare, Plus, RefreshCcw, Repeat2 } from "lucide-react";
import { useThreadTime } from "@/components/app/hooks/useThreadTime";
import { useWorkspaceNavigation } from "@/components/app/hooks/useWorkspaceNavigation";
import {
  buildForgeExternalUrls,
  buildIssueHubModel,
  buildIssueHubStats,
  buildPullRequestHubModel,
  buildPullRequestHubStats
} from "@/components/app/logic/forge-items/hub";
import { WorkspaceHomeHeading } from "@/components/app/panels/workspace-home/WorkspaceHomeHeading";
import type { ForgeHubShortcutItem, ForgeItemsHubProps } from "@/components/app/types/forge-items/hub.types";
import { ForgeProviderIcon } from "@/components/app/views/ForgeProviderIcon";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { WorkspaceHubBreakdownCard } from "@/components/app/panels/workspace-hub/WorkspaceHubBreakdownCard";
import { WorkspaceHubShortcuts } from "@/components/app/panels/workspace-hub/WorkspaceHubShortcuts";
import { WorkspaceHubStatGrid } from "@/components/app/panels/workspace-hub/WorkspaceHubStatGrid";
import { ForgeHubItemRow } from "./ForgeHubItemRow";
import { ForgeHubRunList } from "./ForgeHubRunList";
import { ForgeHubSection } from "./ForgeHubSection";

/** Landing hub for Issues and Pull/Merge Requests: flat header, metric strip, grouped lists and a quiet insights rail. */
export function ForgeItemsHub({
  workspace,
  kind,
  overview,
  repo,
  openTabs,
  loading,
  onRefresh,
  onOpenItem,
  onOpenRelatedItem,
  onFocusTab,
  onOpenUrl,
  onOpenRun,
  onCreatePullRequest,
  onCreateIssue
}: ForgeItemsHubProps) {
  const { openTool } = useWorkspaceNavigation();
  const nowMs = useThreadTime();
  const projectId = workspace.project.id;
  const isIssues = kind === "issue";
  const provider = repo.provider;
  const providerName = provider === "gitlab" ? "GitLab" : "GitHub";
  const title = isIssues ? "Issues" : provider === "github" ? "Pull requests" : "Merge requests";
  const externalUrls = useMemo(() => buildForgeExternalUrls(repo, kind), [repo, kind]);

  const worktreeBranches = useMemo(
    () => workspace.worktrees.map((worktree) => worktree.branch),
    [workspace.worktrees]
  );

  const prModel = useMemo(
    () =>
      isIssues
        ? null
        : buildPullRequestHubModel({
            pullRequests: overview.pullRequests,
            gitlabUserMergeRequests: overview.gitlabUserMergeRequests,
            worktreeBranches,
            workflowRuns: overview.workflowRuns,
            nowMs
          }),
    [isIssues, overview.pullRequests, overview.gitlabUserMergeRequests, worktreeBranches, overview.workflowRuns, nowMs]
  );

  const issueModel = useMemo(
    () => (isIssues ? buildIssueHubModel({ issues: overview.issues, nowMs }) : null),
    [isIssues, overview.issues, nowMs]
  );

  const stats = issueModel
    ? buildIssueHubStats(issueModel)
    : prModel
      ? buildPullRequestHubStats(prModel, workspace.worktrees.length)
      : [];

  const shortcuts: ForgeHubShortcutItem[] = isIssues
    ? [
        {
          id: "open-prs",
          label: provider === "gitlab" ? "Merge requests" : "Pull requests",
          hint: "Review open repository changes",
          count: overview.pullRequests.length,
          icon: <GitPullRequest className="size-3.5" aria-hidden="true" />,
          onSelect: () => openTool(projectId, "merge-requests")
        },
        {
          id: "open-tasks",
          label: "Task board",
          hint: "Break issues down into workspace tasks",
          icon: <KanbanSquare className="size-3.5" aria-hidden="true" />,
          onSelect: () => openTool(projectId, "tasks")
        },
        {
          id: "open-workflows",
          label: "Workflows",
          hint: "Run automated issue-to-PR loops",
          icon: <Repeat2 className="size-3.5" aria-hidden="true" />,
          onSelect: () => openTool(projectId, "workflows")
        }
      ]
    : [
        {
          id: "open-issues",
          label: "Issues",
          hint: "Browse open repository issues",
          count: overview.issues.length,
          icon: <CircleDot className="size-3.5" aria-hidden="true" />,
          onSelect: () => openTool(projectId, "issues")
        },
        {
          id: "open-worktrees",
          label: "Worktrees",
          hint: "Manage isolated checkouts",
          count: workspace.worktrees.length,
          icon: <GitBranch className="size-3.5" aria-hidden="true" />,
          onSelect: () => openTool(projectId, "worktrees")
        },
        {
          id: "open-external",
          label: `Open on ${providerName}`,
          hint: repo.fullName,
          icon: <ArrowUpRight className="size-3.5" aria-hidden="true" />,
          onSelect: () => onOpenUrl(externalUrls.listUrl)
        }
      ];

  const HeroIcon = isIssues ? CircleDot : GitPullRequest;
  const createLabel = isIssues ? "New issue" : provider === "gitlab" ? "New merge request" : "New pull request";
  const relatedPrs = isIssues ? overview.pullRequests.slice(0, 3) : [];
  const hasAnyItems = isIssues ? (issueModel?.stats.total ?? 0) > 0 : (prModel?.stats.total ?? 0) > 0;
  const sectionProps = { kind, provider, nowMs, onOpen: onOpenItem } as const;

  return (
    <section aria-label={`${title} hub for ${workspace.project.name}`} className="h-full min-h-0 overflow-y-auto bg-background">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-6 py-6 sm:px-8 sm:py-8">
        <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
          <div className="min-w-0">
            <button
              type="button"
              onClick={() => onOpenUrl(externalUrls.listUrl)}
              title={`Open ${repo.fullName} on ${providerName}`}
              className="group -mx-1 inline-flex max-w-full items-center gap-1.5 rounded px-1 text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ForgeProviderIcon provider={provider} className="size-3.5 shrink-0" />
              <span className="truncate font-mono">{repo.fullName}</span>
              <ArrowUpRight className="size-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" aria-hidden="true" />
            </button>
            <h1 className="pixel-text-in mt-1 text-2xl font-semibold tracking-tight text-foreground">{title}</h1>
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="size-8 p-0 text-muted-foreground hover:text-foreground"
              disabled={loading}
              onClick={onRefresh}
              aria-label={`Refresh ${title.toLowerCase()}`}
              title="Refresh"
            >
              <RefreshCcw className={cn("size-3.5", loading && "motion-safe:animate-spin")} aria-hidden="true" />
            </Button>
            <Button type="button" size="sm" className="h-8 gap-1.5 text-xs" onClick={isIssues ? onCreateIssue : onCreatePullRequest}>
              <Plus className="size-3.5" aria-hidden="true" />
              {createLabel}
            </Button>
          </div>
        </header>

        <WorkspaceHubStatGrid stats={stats} />

        <div className="grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_17rem] lg:items-start">
          <div className="flex min-w-0 flex-col gap-8">
            {openTabs.length > 0 && (
              <section aria-labelledby="forge-hub-open-tabs">
                <WorkspaceHomeHeading id="forge-hub-open-tabs" count={openTabs.length}>
                  Continue
                </WorkspaceHomeHeading>
                <div className="flex flex-wrap gap-1.5">
                  {openTabs.map((tab) => {
                    const TabIcon = tab.kind === "workflow_run" ? Activity : HeroIcon;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => onFocusTab(tab.id)}
                        className="inline-flex h-7 max-w-full items-center gap-1.5 rounded-md border border-border/60 px-2.5 text-xs text-foreground/90 transition-colors hover:border-border hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <TabIcon className="size-3 shrink-0 text-muted-foreground" aria-hidden="true" />
                        <span className="truncate">{tab.title}</span>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {!hasAnyItems ? (
              <div className="flex flex-col items-center rounded-xl border border-dashed border-border/60 px-6 py-14 text-center">
                <HeroIcon className="size-5 text-muted-foreground/70" aria-hidden="true" />
                <h2 className="mt-3 text-sm font-medium text-foreground">No open {title.toLowerCase()}</h2>
                <p className="mt-1 max-w-sm text-xs text-muted-foreground">
                  {isIssues
                    ? "Open issues from this repository will be grouped here by activity. Use the sidebar anytime to search."
                    : "Open requests from this repository will be grouped here by local branch, review readiness, and staleness."}
                </p>
              </div>
            ) : issueModel ? (
              <>
                <ForgeHubSection id="recent-issues" title="Recently active" items={issueModel.recentItems} {...sectionProps} />
                <ForgeHubSection id="month-issues" title="Earlier this month" items={issueModel.thisMonthItems} {...sectionProps} />
                <ForgeHubSection id="older-issues" title="Needs triage" items={issueModel.olderItems} tone="attention" {...sectionProps} />
              </>
            ) : prModel ? (
              <>
                <ForgeHubSection id="local-branches" title="On your local branches" items={prModel.localBranchItems} {...sectionProps} />
                <ForgeHubSection id="ready-review" title="Ready for review" items={prModel.readyItems} {...sectionProps} />
                <ForgeHubSection id="stale-prs" title="Stale" items={prModel.staleItems} tone="attention" {...sectionProps} />
                <ForgeHubSection id="draft-prs" title="Drafts" items={prModel.draftItems} {...sectionProps} />
                <ForgeHubSection id="assigned-elsewhere" title="Assigned to you across GitLab" items={prModel.assignedElsewhereItems} {...sectionProps} />
              </>
            ) : null}
          </div>

          <aside aria-label={`${title} shortcuts and insights`} className="flex min-w-0 flex-col gap-8">
            <WorkspaceHubShortcuts id="actions" title="Jump to" items={shortcuts} />

            {prModel && (
              <>
                <ForgeHubRunList
                  title={provider === "gitlab" ? "Recent pipelines" : "Recent CI runs"}
                  runs={prModel.recentRuns}
                  nowMs={nowMs}
                  onOpenRun={onOpenRun}
                />
                <WorkspaceHubBreakdownCard id="targets" title="By target branch" entries={prModel.byTargetBranch} />
                <WorkspaceHubBreakdownCard id="authors" title="Top authors" entries={prModel.byAuthor} showInitials />
              </>
            )}

            {issueModel && (
              <>
                <WorkspaceHubBreakdownCard id="reporters" title="Top reporters" entries={issueModel.byAuthor} showInitials />
                {relatedPrs.length > 0 && (
                  <section aria-labelledby="forge-hub-related-prs">
                    <WorkspaceHomeHeading id="forge-hub-related-prs" count={overview.pullRequests.length}>
                      {provider === "gitlab" ? "Merge requests" : "Pull requests"}
                    </WorkspaceHomeHeading>
                    <ul className="divide-y divide-border/50 overflow-hidden rounded-xl border border-border/60">
                      {relatedPrs.map((pr, index) => (
                        <li key={pr.id}>
                          <ForgeHubItemRow
                            kind="pull_request"
                            provider={provider}
                            item={pr}
                            nowMs={nowMs}
                            order={index}
                            onOpen={(item) => onOpenRelatedItem("pull_request", item)}
                          />
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </>
            )}
          </aside>
        </div>
      </div>
    </section>
  );
}
