import type { ForgeWorkItemKind, ForgeWorkItemSummary } from "@shared/appTypes";
import { isDraftRequest, selectForgeItems } from "@/components/app/logic/forge-items/list";
import type { ItemFilter } from "@/components/app/types/forge-items/list.types";
import type {
  ForgeSidebarAuthorOption,
  ForgeSidebarGroup,
  ForgeSidebarGrouping,
  ForgeSidebarViewOptionsState
} from "@/components/app/types/forge-items/sidebarView.types";

const DAY_MS = 24 * 60 * 60 * 1000;
const RECENT_MS = 7 * DAY_MS;
const STALE_ISSUE_MS = 30 * DAY_MS;
const STALE_PR_MS = 14 * DAY_MS;

function parseUpdatedMs(value: string): number {
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function isIssueRecent(item: ForgeWorkItemSummary, nowMs: number): boolean {
  const updatedMs = parseUpdatedMs(item.updatedAt);
  return updatedMs > 0 && Math.max(0, nowMs - updatedMs) <= RECENT_MS;
}

export function isIssueStale(item: ForgeWorkItemSummary, nowMs: number): boolean {
  const updatedMs = parseUpdatedMs(item.updatedAt);
  return updatedMs === 0 || Math.max(0, nowMs - updatedMs) > STALE_ISSUE_MS;
}

export function availableForgeSidebarGroupings(kind: ForgeWorkItemKind): readonly { id: ForgeSidebarGrouping; label: string }[] {
  if (kind === "issue") {
    return [
      { id: "none", label: "No grouping" },
      { id: "activity", label: "Activity" },
      { id: "author", label: "Author" },
      { id: "month", label: "Month" }
    ];
  }
  return [
    { id: "none", label: "No grouping" },
    { id: "status", label: "Status" },
    { id: "activity", label: "Activity" },
    { id: "target-branch", label: "Target branch" },
    { id: "author", label: "Author" },
    { id: "month", label: "Month" }
  ];
}

export function collectForgeSidebarAuthors(items: readonly ForgeWorkItemSummary[]): ForgeSidebarAuthorOption[] {
  const counts = new Map<string, number>();
  for (const item of items) {
    const author = item.author?.trim() || "Unknown";
    counts.set(author, (counts.get(author) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))
    .map(([author, count]) => ({ author, count }));
}

export function filterAndSortForgeSidebarItems(
  items: readonly ForgeWorkItemSummary[],
  kind: ForgeWorkItemKind,
  query: string,
  options: ForgeSidebarViewOptionsState,
  nowMs: number
): ForgeWorkItemSummary[] {
  const prFilter: ItemFilter =
    kind === "pull_request" && (options.filter === "ready" || options.filter === "draft")
      ? options.filter
      : "all";

  let selected = selectForgeItems(items, { query, filter: prFilter, sort: options.sort }, kind);

  if (kind === "issue") {
    if (options.filter === "recent") {
      selected = selected.filter((item) => isIssueRecent(item, nowMs));
    } else if (options.filter === "stale") {
      selected = selected.filter((item) => isIssueStale(item, nowMs));
    }
  }

  if (options.author) {
    selected = selected.filter((item) => (item.author?.trim() || "Unknown") === options.author);
  }

  return selected;
}

export function groupForgeSidebarItems(
  items: readonly ForgeWorkItemSummary[],
  kind: ForgeWorkItemKind,
  grouping: ForgeSidebarGrouping,
  nowMs: number
): ForgeSidebarGroup[] {
  if (!items.length) return [];
  if (grouping === "none") {
    return [{ id: "all", label: null, items: [...items] }];
  }

  if (grouping === "activity") {
    if (kind === "issue") {
      const recent: ForgeSidebarGroup = { id: "recent", label: "Recently active (7d)", items: [] };
      const month: ForgeSidebarGroup = { id: "month", label: "Earlier this month", items: [] };
      const stale: ForgeSidebarGroup = { id: "stale", label: "Needs triage (>30d)", items: [] };
      for (const item of items) {
        if (isIssueRecent(item, nowMs)) recent.items.push(item);
        else if (isIssueStale(item, nowMs)) stale.items.push(item);
        else month.items.push(item);
      }
      return [recent, month, stale].filter((group) => group.items.length > 0);
    }

    const recent: ForgeSidebarGroup = { id: "recent", label: "Active this week", items: [] };
    const earlier: ForgeSidebarGroup = { id: "earlier", label: "Earlier", items: [] };
    const stale: ForgeSidebarGroup = { id: "stale", label: "Stale (>14d)", items: [] };
    for (const item of items) {
      const updatedMs = parseUpdatedMs(item.updatedAt);
      const ageMs = updatedMs > 0 ? Math.max(0, nowMs - updatedMs) : 0;
      if (updatedMs > 0 && ageMs <= RECENT_MS) recent.items.push(item);
      else if (updatedMs > 0 && ageMs > STALE_PR_MS) stale.items.push(item);
      else earlier.items.push(item);
    }
    return [recent, earlier, stale].filter((group) => group.items.length > 0);
  }

  if (grouping === "status" && kind === "pull_request") {
    const ready: ForgeSidebarGroup = { id: "ready", label: "Ready for review", items: [] };
    const drafts: ForgeSidebarGroup = { id: "draft", label: "Drafts", items: [] };
    for (const item of items) {
      (isDraftRequest(item) ? drafts : ready).items.push(item);
    }
    return [ready, drafts].filter((group) => group.items.length > 0);
  }

  const buckets = new Map<string, ForgeSidebarGroup>();
  const monthFormatter = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" });

  for (const item of items) {
    let id: string;
    let label: string;
    if (grouping === "author") {
      label = item.author?.trim() || "Unknown";
      id = `author:${label}`;
    } else if (grouping === "target-branch") {
      label = item.targetBranch?.trim() || "Default branch";
      id = `target:${label}`;
    } else {
      const updatedMs = parseUpdatedMs(item.updatedAt);
      if (updatedMs > 0) {
        const date = new Date(updatedMs);
        id = `month:${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
        label = monthFormatter.format(date);
      } else {
        id = "month:unknown";
        label = "Unknown date";
      }
    }

    const existing = buckets.get(id);
    if (existing) existing.items.push(item);
    else buckets.set(id, { id, label, items: [item] });
  }

  const groups = [...buckets.values()];
  if (grouping === "author" || grouping === "target-branch") {
    groups.sort((left, right) => right.items.length - left.items.length || (left.label ?? "").localeCompare(right.label ?? ""));
  }
  return groups;
}
