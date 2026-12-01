import type { ForgeWorkItemKind, ForgeWorkItemSummary } from "@shared/appTypes";
import type { ItemSort } from "./list.types";

export type IssueSidebarFilter = "all" | "recent" | "stale";
export type PullRequestSidebarFilter = "all" | "ready" | "draft";
export type ForgeSidebarFilter = IssueSidebarFilter | PullRequestSidebarFilter;

export type ForgeSidebarGrouping = "none" | "activity" | "author" | "month" | "status" | "target-branch";

export interface ForgeSidebarAuthorOption {
  author: string;
  count: number;
}

export interface ForgeSidebarGroup {
  id: string;
  label: string | null;
  items: ForgeWorkItemSummary[];
}

export interface ForgeSidebarViewOptionsState {
  filter: ForgeSidebarFilter;
  author: string | null;
  grouping: ForgeSidebarGrouping;
  sort: ItemSort;
}

export interface ForgeSidebarViewOptionsProps {
  kind: ForgeWorkItemKind;
  authors: readonly ForgeSidebarAuthorOption[];
  author: string | null;
  grouping: ForgeSidebarGrouping;
  sort: ItemSort;
  hasFilterActive: boolean;
  onAuthorChange(author: string | null): void;
  onGroupingChange(grouping: ForgeSidebarGrouping): void;
  onSortChange(sort: ItemSort): void;
  onReset(): void;
}
