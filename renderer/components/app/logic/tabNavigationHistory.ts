import type { WorkspaceToolId } from "@/components/app/types/workspaceNavigation.types";
import { getWorkspaceSessionTabId } from "@/components/app/logic/workspaceSessionTabs";
import type { ClosedTabRecord, NavigationView, NavigationVisit, TabsByMode, TabNavigationHistoryState } from "@/components/app/types/tabNavigationHistory.types";

const MAX_HISTORY_ENTRIES = 50;
const MAX_CLOSED_TABS = 20;

export const EMPTY_TAB_NAVIGATION_HISTORY: TabNavigationHistoryState = { entries: [], index: -1 };

export function currentVisit(view: NavigationView): NavigationVisit {
  const { routeTool, activeMode, activeTabId, preferences, globalHome, obsidianPath } = view;
  if (globalHome) return { mode: "home", id: null };
  if (routeTool === "documents" && obsidianPath !== undefined) return { mode: "obsidian", id: obsidianPath };
  if (activeMode && activeTabId) return { mode: activeMode, id: activeTabId };
  if (routeTool) return { mode: "tool", id: routeTool };
  switch (preferences.sidebarMode) {
    case "threads": return { mode: "threads-home", id: null };
    case "bots": return { mode: "bots-home", id: preferences.botsHome };
    case "apps": return { mode: "apps", id: preferences.activeAppId };
    case "inbox": return { mode: "inbox", id: preferences.inboxView };
    case "mobile": return { mode: "mobile", id: null };
  }
}

function sameVisit(a: NavigationVisit | undefined, b: NavigationVisit): boolean {
  return a?.mode === b.mode && a.id === b.id;
}

export function recordTabVisit(state: TabNavigationHistoryState, visit: NavigationVisit): TabNavigationHistoryState {
  if (sameVisit(state.entries[state.index], visit)) return state;
  const entries = [...state.entries.slice(0, state.index + 1), visit].slice(-MAX_HISTORY_ENTRIES);
  return { entries, index: entries.length - 1 };
}

export function findVisitedTab(tabs: TabsByMode, mode: keyof TabsByMode, id: string) {
  return tabs[mode].find((tab) => getWorkspaceSessionTabId(tab) === id);
}

function canRestore(visit: NavigationVisit, tabs: TabsByMode, tools: readonly WorkspaceToolId[]): boolean {
  switch (visit.mode) {
    case "home":
    case "threads-home":
    case "bots-home":
    case "apps":
    case "inbox":
    case "mobile":
      return true;
    case "obsidian": return tools.includes("documents");
    case "tool": {
      // These tools always display a tab when one exists. An old empty state is no longer reachable.
      const tool = visit.id;
      if (!tools.includes(tool)) return false;
      if (tool === "files" || tool === "terminals" || tool === "browser" || tool === "documents") {
        return tabs[tool].length === 0;
      }
      return true;
    }
    default:
      return (visit.mode === "threads" || visit.mode === "bots" || tools.includes(visit.mode))
        && !!findVisitedTab(tabs, visit.mode, visit.id);
  }
}

/** A closed tab can leave the current destination on both sides of the gap. Skip both. */
export function stepTabHistory(
  state: TabNavigationHistoryState,
  direction: -1 | 1,
  tabs: TabsByMode,
  tools: readonly WorkspaceToolId[]
): TabNavigationHistoryState | null {
  for (let i = state.index + direction; i >= 0 && i < state.entries.length; i += direction) {
    const visit = state.entries[i];
    if (!sameVisit(state.entries[state.index], visit) && canRestore(visit, tabs, tools)) {
      return { entries: state.entries, index: i };
    }
  }
  return null;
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
