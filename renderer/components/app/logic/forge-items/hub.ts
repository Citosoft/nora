import type {
  ForgeRepoSummary,
  ForgeWorkflowRunSummary,
  ForgeWorkItemSummary
} from "@shared/appTypes";
import { isDraftRequest } from "@/components/app/logic/forge-items/list";
import type {
  ForgeHubCountEntry,
  ForgeHubExternalUrls,
  ForgeHubStat,
  IssueHubModel,
  PullRequestHubModel
} from "@/components/app/types/forge-items/hub.types";

const DAY_MS = 24 * 60 * 60 * 1000;
const RECENT_WINDOW_MS = 7 * DAY_MS;
const STALE_PR_WINDOW_MS = 14 * DAY_MS;
const QUIET_ISSUE_WINDOW_MS = 30 * DAY_MS;

function parseUpdatedMs(value: string): number {
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function sortByRecentlyUpdated(items: readonly ForgeWorkItemSummary[]): ForgeWorkItemSummary[] {
  return [...items].sort((left, right) => {
    const diff = parseUpdatedMs(right.updatedAt) - parseUpdatedMs(left.updatedAt);
    return diff !== 0 ? diff : right.number - left.number;
  });
}

function buildTopCounts(values: readonly (string | null | undefined)[], max = 5): ForgeHubCountEntry[] {
  const counts = new Map<string, number>();
  for (const raw of values) {
    const label = raw?.trim();
    if (!label) continue;
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))
    .slice(0, max)
    .map(([label, count]) => ({ key: label, label, count }));
}

export function buildPullRequestHubModel(input: {
  pullRequests: readonly ForgeWorkItemSummary[];
  gitlabUserMergeRequests?: readonly ForgeWorkItemSummary[];
  worktreeBranches: readonly string[];
  workflowRuns?: readonly ForgeWorkflowRunSummary[];
  nowMs: number;
}): PullRequestHubModel {
  const sorted = sortByRecentlyUpdated(input.pullRequests);
  const localBranches = new Set(
    input.worktreeBranches.map((branch) => branch.trim()).filter(Boolean)
  );
  const projectIds = new Set(sorted.map((item) => item.id));

  let readyCount = 0;
  let draftCount = 0;
  let recentCount = 0;
  let staleCount = 0;
  const localBranchItems: ForgeWorkItemSummary[] = [];
  const readyItems: ForgeWorkItemSummary[] = [];
  const staleItems: ForgeWorkItemSummary[] = [];
  const draftItems: ForgeWorkItemSummary[] = [];

  for (const item of sorted) {
    const draft = isDraftRequest(item);
    const updatedMs = parseUpdatedMs(item.updatedAt);
    const ageMs = updatedMs > 0 ? Math.max(0, input.nowMs - updatedMs) : 0;
    const isRecent = updatedMs > 0 && ageMs <= RECENT_WINDOW_MS;
    const isStale = updatedMs > 0 && ageMs > STALE_PR_WINDOW_MS;
    const matchesLocalBranch = Boolean(item.sourceBranch && localBranches.has(item.sourceBranch.trim()));

    if (draft) draftCount += 1;
    else readyCount += 1;
    if (isRecent) recentCount += 1;
    if (isStale) staleCount += 1;

    if (matchesLocalBranch) {
      localBranchItems.push(item);
    } else if (draft) {
      draftItems.push(item);
    } else if (isStale) {
      staleItems.push(item);
    } else {
      readyItems.push(item);
    }
  }

  const assignedElsewhereItems = sortByRecentlyUpdated(
    (input.gitlabUserMergeRequests ?? []).filter((item) => !projectIds.has(item.id))
  );

  return {
    stats: {
      total: sorted.length,
      readyCount,
      draftCount,
      recentCount,
      staleCount,
      localBranchMatchCount: localBranchItems.length
    },
    localBranchItems,
    readyItems,
    staleItems,
    draftItems,
    assignedElsewhereItems,
    byTargetBranch: buildTopCounts(sorted.map((item) => item.targetBranch)),
    byAuthor: buildTopCounts(sorted.map((item) => item.author || "Unknown")),
    recentRuns: [...(input.workflowRuns ?? [])].slice(0, 4)
  };
}

export function buildIssueHubModel(input: {
  issues: readonly ForgeWorkItemSummary[];
  nowMs: number;
}): IssueHubModel {
  const sorted = sortByRecentlyUpdated(input.issues);
  const authors = new Set<string>();
  const recentItems: ForgeWorkItemSummary[] = [];
  const thisMonthItems: ForgeWorkItemSummary[] = [];
  const olderItems: ForgeWorkItemSummary[] = [];

  for (const item of sorted) {
    const author = item.author?.trim();
    if (author) authors.add(author);
    const updatedMs = parseUpdatedMs(item.updatedAt);
    const ageMs = updatedMs > 0 ? Math.max(0, input.nowMs - updatedMs) : 0;
    if (updatedMs > 0 && ageMs <= RECENT_WINDOW_MS) {
      recentItems.push(item);
    } else if (updatedMs > 0 && ageMs <= QUIET_ISSUE_WINDOW_MS) {
      thisMonthItems.push(item);
    } else {
      olderItems.push(item);
    }
  }

  return {
    stats: {
      total: sorted.length,
      activeThisWeekCount: recentItems.length,
      quietCount: olderItems.length,
      contributorCount: authors.size
    },
    recentItems,
    thisMonthItems,
    olderItems,
    byAuthor: buildTopCounts(sorted.map((item) => item.author || "Unknown"))
  };
}

/** Headline metrics for the Issues hub. */
export function buildIssueHubStats(model: IssueHubModel): ForgeHubStat[] {
  const { total, activeThisWeekCount, quietCount, contributorCount } = model.stats;
  return [
    { id: "open", label: "Open", value: total, hint: "Loaded from repository" },
    { id: "active-week", label: "Active", value: activeThisWeekCount, hint: "Updated in the last 7 days" },
    { id: "quiet", label: "Needs triage", value: quietCount, hint: "Untouched for 30+ days", tone: "attention" },
    { id: "contributors", label: "Reporters", value: contributorCount, hint: "Unique issue authors" }
  ];
}

/** Headline metrics for the Pull/Merge Requests hub; the third slot shows stale work when any exists. */
export function buildPullRequestHubStats(model: PullRequestHubModel, worktreeCount: number): ForgeHubStat[] {
  const { total, readyCount, draftCount, staleCount, recentCount, localBranchMatchCount } = model.stats;
  const hasStale = staleCount > 0;
  return [
    { id: "ready", label: "Ready for review", value: readyCount, hint: `${total} open in total` },
    { id: "drafts", label: "Drafts", value: draftCount, hint: "Work in progress" },
    hasStale
      ? { id: "stale", label: "Stale", value: staleCount, hint: "No activity for 14+ days", tone: "attention" }
      : { id: "recent", label: "Active", value: recentCount, hint: "Updated in the last 7 days" },
    {
      id: "local-branches",
      label: "On local branches",
      value: localBranchMatchCount,
      hint: `Across ${worktreeCount} ${worktreeCount === 1 ? "worktree" : "worktrees"}`
    }
  ];
}

export function formatRelativeForgeAge(value: string, nowMs: number): string {
  const parsed = parseUpdatedMs(value);
  if (!parsed) return "";
  const diffMs = Math.max(0, nowMs - parsed);
  const minutes = Math.floor(diffMs / (60 * 1000));
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 14) return `${days}d ago`;
  const weeks = Math.floor(days / 7);
  if (days < 60) return `${weeks}w ago`;
  const months = Math.floor(days / 30);
  return `${months}mo ago`;
}

export function buildForgeExternalUrls(repo: Pick<ForgeRepoSummary, "provider" | "webUrl">, kind: "pull_request" | "issue"): ForgeHubExternalUrls {
  const base = repo.webUrl.replace(/\/+$/, "");
  if (repo.provider === "gitlab") {
    return {
      listUrl: kind === "issue" ? `${base}/-/issues` : `${base}/-/merge_requests`,
      newIssueUrl: `${base}/-/issues/new`
    };
  }
  return {
    listUrl: kind === "issue" ? `${base}/issues` : `${base}/pulls`,
    newIssueUrl: `${base}/issues/new`
  };
}
