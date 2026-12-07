import type { ClosedTabRecord, TabNavigationHistoryState } from "@/components/app/types/tabNavigationHistory.types";

const MAX_HISTORY_ENTRIES = 50;
const MAX_CLOSED_TABS = 20;

export const EMPTY_TAB_NAVIGATION_HISTORY: TabNavigationHistoryState = { entries: [], index: -1 };

/** Records a visited tab id, clearing forward history and deduplicating consecutive visits. */
export function recordTabVisit(state: TabNavigationHistoryState, tabId: string): TabNavigationHistoryState {
  if (!tabId) return state;
  if (state.index >= 0 && state.entries[state.index] === tabId) return state;
  const prefix = state.entries.slice(0, state.index + 1);
  const next = [...prefix, tabId];
  const trimmed = next.length > MAX_HISTORY_ENTRIES ? next.slice(next.length - MAX_HISTORY_ENTRIES) : next;
  return { entries: trimmed, index: trimmed.length - 1 };
}

/** Steps backward to the nearest visited tab that still exists in `liveTabIds`. */
export function stepTabHistoryBack(
  state: TabNavigationHistoryState,
  liveTabIds: ReadonlySet<string>
): { state: TabNavigationHistoryState; targetId: string | null } {
  for (let i = state.index - 1; i >= 0; i--) {
    const candidate = state.entries[i];
    if (candidate && liveTabIds.has(candidate)) {
      return { state: { entries: state.entries, index: i }, targetId: candidate };
    }
  }
  return { state, targetId: null };
}

/** Steps forward to the nearest visited tab that still exists in `liveTabIds`. */
export function stepTabHistoryForward(
  state: TabNavigationHistoryState,
  liveTabIds: ReadonlySet<string>
): { state: TabNavigationHistoryState; targetId: string | null } {
  for (let i = state.index + 1; i < state.entries.length; i++) {
    const candidate = state.entries[i];
    if (candidate && liveTabIds.has(candidate)) {
      return { state: { entries: state.entries, index: i }, targetId: candidate };
    }
  }
  return { state, targetId: null };
}

export function pushClosedTab(stack: readonly ClosedTabRecord[], record: ClosedTabRecord): ClosedTabRecord[] {
  const deduped = stack.filter((item) => !(item.kind === record.kind && item.id === record.id));
  const next = [...deduped, record];
  return next.length > MAX_CLOSED_TABS ? next.slice(next.length - MAX_CLOSED_TABS) : next;
}

export function popClosedTab(stack: readonly ClosedTabRecord[]): { stack: ClosedTabRecord[]; record: ClosedTabRecord | null } {
  if (!stack.length) return { stack: [...stack], record: null };
  const record = stack[stack.length - 1] ?? null;
  return { stack: stack.slice(0, -1), record };
}
