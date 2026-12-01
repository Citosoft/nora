import type {
  ForgeOverview,
  ForgeProvider,
  ForgeRepoSummary,
  ForgeWorkflowRunSummary,
  ForgeWorkItemKind,
  ForgeWorkItemSummary,
  WorkspaceSummary
} from "@shared/appTypes";
import type { ForgeViewerTabState } from "@/components/app/types";
import type {
  WorkspaceHubCountEntry,
  WorkspaceHubShortcutItem,
  WorkspaceHubStat,
  WorkspaceHubTone
} from "@/components/app/types/workspace-hub/hub.types";

export type ForgeHubTone = WorkspaceHubTone;
export type ForgeHubStat = WorkspaceHubStat;
export type ForgeHubCountEntry = WorkspaceHubCountEntry;
export type ForgeHubShortcutItem = WorkspaceHubShortcutItem;

export interface PullRequestHubModel {
  stats: {
    total: number;
    readyCount: number;
    draftCount: number;
    recentCount: number;
    staleCount: number;
    localBranchMatchCount: number;
  };
  localBranchItems: ForgeWorkItemSummary[];
  readyItems: ForgeWorkItemSummary[];
  staleItems: ForgeWorkItemSummary[];
  draftItems: ForgeWorkItemSummary[];
  assignedElsewhereItems: ForgeWorkItemSummary[];
  byTargetBranch: ForgeHubCountEntry[];
  byAuthor: ForgeHubCountEntry[];
  recentRuns: ForgeWorkflowRunSummary[];
}

export interface IssueHubModel {
  stats: {
    total: number;
    activeThisWeekCount: number;
    quietCount: number;
    contributorCount: number;
  };
  recentItems: ForgeWorkItemSummary[];
  thisMonthItems: ForgeWorkItemSummary[];
  olderItems: ForgeWorkItemSummary[];
  byAuthor: ForgeHubCountEntry[];
}

export interface ForgeHubExternalUrls {
  listUrl: string;
  newIssueUrl: string;
}

export interface ForgeHubSectionProps {
  id: string;
  title: string;
  kind: ForgeWorkItemKind;
  provider: ForgeProvider;
  items: readonly ForgeWorkItemSummary[];
  nowMs: number;
  tone?: ForgeHubTone;
  limit?: number;
  onOpen(item: ForgeWorkItemSummary): void;
}

export interface ForgeHubItemRowProps {
  kind: ForgeWorkItemKind;
  provider: ForgeProvider;
  item: ForgeWorkItemSummary;
  nowMs: number;
  order: number;
  tone?: ForgeHubTone;
  onOpen(item: ForgeWorkItemSummary): void;
}

export interface ForgeHubRunListProps {
  title: string;
  runs: readonly ForgeWorkflowRunSummary[];
  nowMs: number;
  onOpenRun(run: ForgeWorkflowRunSummary): void;
}

export interface ForgeItemsHubProps {
  workspace: WorkspaceSummary;
  kind: ForgeWorkItemKind;
  overview: ForgeOverview;
  repo: ForgeRepoSummary;
  openTabs: readonly ForgeViewerTabState[];
  loading: boolean;
  onRefresh(): void;
  onOpenItem(item: ForgeWorkItemSummary): void;
  onOpenRelatedItem(kind: ForgeWorkItemKind, item: ForgeWorkItemSummary): void;
  onFocusTab(tabId: string): void;
  onOpenUrl(url: string): void;
  onOpenRun(run: ForgeWorkflowRunSummary): void;
  onCreatePullRequest(): void;
  onCreateIssue(): void;
}
