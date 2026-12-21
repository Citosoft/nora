import type { LucideIcon } from "lucide-react";
import type { HomeBot } from "../work-home/workHome.types";

/** A section of results. Display order is the order of the list the palette is given. */
export interface QuickSearchGroup {
  id: string;
  label: string;
  icon: LucideIcon;
}

export interface QuickSearchRow<TPick> {
  key: string;
  /** The `id` of the group this row belongs to. */
  group: string;
  title: string;
  subtitle: string | null;
  /** Lower-cased text the query is matched against. */
  searchText: string;
  pick: TPick;
  /** Shown beside the title when the row is a bot, so bots look the same here as in every other list. */
  bot?: Pick<HomeBot, "name" | "avatar"> | null;
}

export interface QuickSearchLabels {
  dialog: string;
  placeholder: string;
  /** Shown when nothing matches the typed query. */
  noMatches: string;
  /** Shown when the palette opens on an empty query and there is nothing to browse. */
  nothingYet: string;
}

export interface QuickSearchOptions<TPick> {
  groups: readonly QuickSearchGroup[];
  /** Every row the palette can show. Called only while it is open, and again when this function changes. */
  buildRows: () => readonly QuickSearchRow<TPick>[];
  /** Rows that always lead the list for the typed text (for example "Ask Nora"). Their group must come first in `groups`. */
  leadingRows?: (query: string) => readonly QuickSearchRow<TPick>[];
  /** Raised when this changes, to open the palette; 0 means no request yet. */
  openRequestId: number;
  onPick: (pick: TPick) => void;
}
