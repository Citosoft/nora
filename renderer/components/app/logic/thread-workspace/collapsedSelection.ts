import type { ThreadListRow } from "@/components/app/types/thread-workspace/list.types";
import type { CollapsedThreadSection, CollapsedThreadSelection } from "@/components/app/types/thread-workspace/navigation.types";

/** Target number of threads to show in the collapsed icon rail before trimming older idle threads. */
export const COLLAPSED_THREAD_LIMIT = 8;

const newestFirst = (a: ThreadListRow, b: ThreadListRow): number =>
  b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id);

const needsAttention = (row: ThreadListRow): boolean =>
  row.status === "Failed" || row.attention || Boolean(row.waitingOn);

const isLiveOrUnread = (row: ThreadListRow): boolean =>
  needsAttention(row) || row.active || row.working || row.unread;

function activityRank(row: ThreadListRow): number {
  if (row.status === "Failed") return 0;
  if (row.waitingOn || row.attention) return 1;
  if (row.working || row.active) return 2;
  if (row.unread) return 3;
  return 4;
}

/**
 * Curates a compact set of threads for the collapsed sidebar rail:
 * 1. All pinned threads (always kept).
 * 2. All threads needing attention, currently active/working, or with unread completions (always kept).
 * 3. Recent Nora threads (and drafts with content) to fill up to `limit` total slots, always ensuring
 *    the currently selected thread is visible without reordering recent rows when clicked.
 */
export function selectCollapsedThreads(
  rows: readonly ThreadListRow[],
  limit = COLLAPSED_THREAD_LIMIT
): CollapsedThreadSelection {
  const pinned: ThreadListRow[] = [];
  const active: ThreadListRow[] = [];
  const recentCandidates: ThreadListRow[] = [];
  const seen = new Set<string>();

  for (const row of rows) {
    if (seen.has(row.id)) continue;
    seen.add(row.id);
    if (row.pinned) {
      pinned.push(row);
      continue;
    }
    if (isLiveOrUnread(row)) {
      active.push(row);
      continue;
    }
    // Skip unimported external sessions and empty untouched drafts in the collapsed rail unless selected.
    if (row.target.kind === "external" && !row.selected) continue;
    if (row.target.kind === "draft" && !row.hasDraft && !row.selected) continue;
    recentCandidates.push(row);
  }

  pinned.sort(newestFirst);
  active.sort((a, b) => activityRank(a) - activityRank(b) || newestFirst(a, b));
  recentCandidates.sort(newestFirst);

  const priorityCount = pinned.length + active.length;
  const remainingSlots = Math.max(0, limit - priorityCount);
  const recent = recentCandidates.slice(0, remainingSlots);

  // Always keep the currently selected thread visible even if it is older than the recent window.
  const selectedOutside = recentCandidates.slice(remainingSlots).find((row) => row.selected);
  if (selectedOutside) {
    if (recent.length > 0 && recent.length >= remainingSlots) {
      recent[recent.length - 1] = selectedOutside;
    } else {
      recent.push(selectedOutside);
    }
  }

  const sections: CollapsedThreadSection[] = [];
  if (pinned.length > 0) sections.push({ id: "pinned", rows: pinned });
  if (active.length > 0) sections.push({ id: "active", rows: active });
  if (recent.length > 0) sections.push({ id: "recent", rows: recent });

  const visibleCount = pinned.length + active.length + recent.length;
  const hiddenCount = Math.max(0, seen.size - visibleCount);
  return { sections, visibleCount, hiddenCount };
}
