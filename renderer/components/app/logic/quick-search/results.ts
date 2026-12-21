import type { QuickSearchGroup, QuickSearchRow } from "@/components/app/types/quick-search/quickSearch.types";

export const QUICK_SEARCH_MAX_PER_GROUP = 25;
/** Shown when the palette opens with an empty query (browse mode). */
export const QUICK_SEARCH_BROWSE_MAX_PER_GROUP = 12;

const normalizeTokens = (query: string): string[] => query.trim().toLowerCase().split(/\s+/).filter(Boolean);
const matchesTokens = (haystack: string, tokens: readonly string[]): boolean => tokens.every((token) => haystack.includes(token));

/** Matches every typed word in any order, keeping each group's own row order and capping each group; no query browses the first rows of each. */
export function quickSearchResults<TPick>(groups: readonly QuickSearchGroup[], rows: readonly QuickSearchRow<TPick>[], query: string): QuickSearchRow<TPick>[] {
  const tokens = normalizeTokens(query);
  return groups.flatMap((group) => {
    const inGroup = rows.filter((row) => row.group === group.id);
    if (!tokens.length) return inGroup.slice(0, QUICK_SEARCH_BROWSE_MAX_PER_GROUP);
    return inGroup.filter((row) => matchesTokens(row.searchText, tokens)).slice(0, QUICK_SEARCH_MAX_PER_GROUP);
  });
}

/** Result sections in group order, each row keeping its position in the flat list for keyboard highlighting. */
export function groupQuickSearchRows<TPick>(groups: readonly QuickSearchGroup[], rows: readonly QuickSearchRow<TPick>[]): { group: QuickSearchGroup; entries: { row: QuickSearchRow<TPick>; flatIndex: number }[] }[] {
  return groups.map((group) => ({
    group,
    entries: rows.flatMap((row, flatIndex) => row.group === group.id ? [{ row, flatIndex }] : [])
  })).filter((section) => section.entries.length > 0);
}
