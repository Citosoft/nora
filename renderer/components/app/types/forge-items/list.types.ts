import type { WorkspaceToolProps } from "../workspaceNavigation.types";
import type { ForgeWorkItemKind, ForgeWorkItemSummary } from "@shared/appTypes";

export type ItemFilter = "all" | "ready" | "draft";
export type ItemSort = "updated" | "newest" | "title";
export interface ItemListOptions {
  query: string;
  filter: ItemFilter;
  sort: ItemSort;
}
export interface ForgeItemsToolProps extends WorkspaceToolProps { kind: ForgeWorkItemKind; }

export interface ItemGroup {
  id: "open" | "draft";
  label: string;
  items: ForgeWorkItemSummary[];
}
