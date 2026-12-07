import { getFileEditorLeafName } from "@/components/app/logic/fileEditorPath";
import { matchesForgeItemModeKind } from "@/components/app/logic/forgeViewerTabs";
import {
  isWorkspaceNoteMarkdownPath,
  isWorkspaceSpecMarkdownPath,
  isWorkspaceTaskMarkdownPath,
  normalizeWorkspaceRelativePath
} from "@/components/app/logic/workspaceNoraPaths";
import { buildDiffWorkspaceSessionTab, getFileWorkspaceSessionTabId, getWorkspaceSessionTabId } from "@/components/app/logic/workspaceSessionTabs";
import type { BrowserTabState, FileEditorTab, ForgeViewerTabState } from "@/components/app/types";
import type {
  ResolveNaturalTabStripModeInput,
  ResolveSessionTabStripModeInput,
  SessionTabStripMode,
  TabModeRecencyMap,
  TitleBarTabMode,
  TitleBarTabModeTarget
} from "@/components/app/types/titleBarTabStrip.types";
import type { WorkspaceSessionTab } from "@/components/app/types/workflow.types";
import type { WorkspaceToolId } from "@/components/app/types/workspaceNavigation.types";
import type { ForgeWorkItemKind, TerminalSession, WorkspaceTaskSummary } from "@shared/appTypes";

const DEFAULT_MAX_RECENT_TABS_PER_MODE = 50;

export const TITLE_BAR_TAB_MODES: readonly TitleBarTabMode[] = [
  "threads",
  "bots",
  "terminals",
  "browser",
  "files",
  "documents",
  "tasks",
  "issues",
  "merge-requests"
];

export function isBotChatSessionTab(tab: WorkspaceSessionTab): boolean {
  return tab.kind === "thread" && (tab.isBotChat ?? tab.participants !== null);
}

/**
 * Determines which session tab strip owns the title bar when no workspace tool is active:
 * - "bots" in Bots view (bot chat tabs only)
 * - "threads" in Threads view, or when a non-bot session item is open from another sidebar mode
 * - null when covered by a workspace tool/overlay or on non-thread/non-bot home views
 */
export function resolveSessionTabStripMode(input: ResolveSessionTabStripModeInput): SessionTabStripMode {
  if (!input.paneActive) {
    return null;
  }
  if (input.sidebarMode === "bots") {
    return "bots";
  }
  if (input.sidebarMode === "threads") {
    return "threads";
  }
  return input.hasActiveSessionItem && !input.activeIsBotChat ? "threads" : null;
}

/**
 * Resolves the tab mode corresponding to the currently active workspace view before any manual toggle override.
 */
export function resolveNaturalTabStripMode(input: ResolveNaturalTabStripModeInput): TitleBarTabMode | null {
  if (!input.hasActiveWorkspace) {
    return null;
  }
  if (
    input.routeTool === "browser" ||
    input.routeTool === "terminals" ||
    input.routeTool === "files" ||
    input.routeTool === "documents" ||
    input.routeTool === "tasks" ||
    input.routeTool === "issues" ||
    input.routeTool === "merge-requests"
  ) {
    return input.routeTool;
  }
  if (input.routeTool !== null) {
    return null;
  }
  return resolveSessionTabStripMode({
    paneActive: !input.obscured,
    sidebarMode: input.sidebarMode,
    hasActiveSessionItem: input.hasActiveSessionItem,
    activeIsBotChat: input.activeIsBotChat
  });
}

/**
 * Returns the tab modes available for a workspace given its enabled workspace tools.
 * Threads and Bots are always available; tool-backed modes require the corresponding tool.
 */
export function getAvailableTitleBarTabModes(availableTools: readonly WorkspaceToolId[]): TitleBarTabMode[] {
  const toolSet = new Set<WorkspaceToolId>(availableTools);
  return TITLE_BAR_TAB_MODES.filter(
    (mode) => mode === "threads" || mode === "bots" || toolSet.has(mode)
  );
}

/**
 * Maps a title-bar tab mode to the app navigation surface (sidebar mode or workspace tool) it owns.
 */
export function resolveTitleBarTabModeTarget(mode: TitleBarTabMode): TitleBarTabModeTarget {
  if (mode === "threads" || mode === "bots") {
    return { kind: "sidebar-mode", sidebarMode: mode };
  }
  return { kind: "workspace-tool", tool: mode };
}

/**
 * Records a tab ID as the most recently active tab for a mode, preserving prior recency order
 * for fallback when the newest tab is later closed.
 */
export function recordTabModeRecency(
  history: TabModeRecencyMap,
  mode: TitleBarTabMode,
  tabId: string,
  maxEntries: number = DEFAULT_MAX_RECENT_TABS_PER_MODE
): TabModeRecencyMap {
  const existing = history[mode] ?? [];
  if (existing[0] === tabId) {
    return history;
  }
  const limit = Math.max(1, maxEntries);
  const next = [tabId, ...existing.filter((id) => id !== tabId)].slice(0, limit);
  return { ...history, [mode]: next };
}

/**
 * Picks the most recent open tab for a mode when switching into it:
 * 1. Most recently active tab from MRU history that is still open
 * 2. The mode's current preferred/persisted active tab ID if still open
 * 3. The last (most recently opened) tab in the mode's tab list
 */
export function resolveMostRecentTabForMode(
  tabs: readonly WorkspaceSessionTab[],
  recentTabIds: readonly string[] | undefined,
  preferredTabId?: string | null
): WorkspaceSessionTab | null {
  if (!tabs.length) {
    return null;
  }
  const byId = new Map<string, WorkspaceSessionTab>(
    tabs.map((tab) => [getWorkspaceSessionTabId(tab), tab])
  );
  if (recentTabIds) {
    for (const id of recentTabIds) {
      const match = byId.get(id);
      if (match) {
        return match;
      }
    }
  }
  if (preferredTabId) {
    const preferred = byId.get(preferredTabId);
    if (preferred) {
      return preferred;
    }
  }
  return tabs[tabs.length - 1] ?? null;
}

export function filterSessionTabsForMode(
  tabs: readonly WorkspaceSessionTab[],
  mode: SessionTabStripMode
): WorkspaceSessionTab[] {
  if (mode === "bots") {
    return tabs.filter(isBotChatSessionTab);
  }
  if (mode === "threads") {
    return tabs.filter((tab) => !isBotChatSessionTab(tab));
  }
  return [];
}

export function buildBrowserModeTabs(
  browserTabs: readonly BrowserTabState[],
  projectId: string
): WorkspaceSessionTab[] {
  return browserTabs
    .filter((tab) => tab.projectId === projectId)
    .map((tab) => ({
      id: tab.id,
      kind: "browser" as const,
      name: tab.title,
      status: tab.status,
      faviconUrl: tab.faviconUrl
    }));
}

export function buildTerminalModeTabs(
  terminals: readonly Pick<TerminalSession, "id" | "name" | "status" | "isBusy" | "detectedAgent">[]
): WorkspaceSessionTab[] {
  return terminals.map((terminal) => ({
    id: terminal.id,
    kind: "terminal" as const,
    name: terminal.name,
    status: terminal.status,
    isBusy: terminal.isBusy,
    detectedAgent: terminal.detectedAgent ?? null
  }));
}

function isFileEditorTabDirty(tab: FileEditorTab): boolean {
  return tab.kind === "text" && tab.isReadOnly !== true && tab.content !== tab.savedContent;
}

/** Files mode tabs: the project's open files (already scoped by `filterFilesModeEditorTabs`), then the open diff. */
export function buildFilesModeTabs(
  fileEditorTabs: readonly FileEditorTab[],
  expandedDiffPath: string | null,
  expandedDiffCount?: number
): WorkspaceSessionTab[] {
  return [
    ...fileEditorTabs.map((tab) => ({
      id: getFileWorkspaceSessionTabId(tab.path),
      kind: "file" as const,
      path: tab.path,
      name: getFileEditorLeafName(tab.path),
      status: isFileEditorTabDirty(tab) ? "starting" as const : "idle" as const
    })),
    ...(expandedDiffPath ? [buildDiffWorkspaceSessionTab(expandedDiffPath, expandedDiffCount)] : [])
  ];
}

export function buildDocumentModeTabs(
  fileEditorTabs: readonly FileEditorTab[],
  projectId: string
): WorkspaceSessionTab[] {
  return fileEditorTabs
    .filter((tab) => tab.projectId === projectId && (isWorkspaceNoteMarkdownPath(tab.path) || isWorkspaceSpecMarkdownPath(tab.path)))
    .map((tab) => ({
      id: getFileWorkspaceSessionTabId(tab.path),
      kind: "file" as const,
      path: tab.path,
      name: getFileEditorLeafName(tab.path),
      status: isFileEditorTabDirty(tab) ? "starting" : "idle"
    }));
}

export function buildTaskModeTabs(
  fileEditorTabs: readonly FileEditorTab[],
  projectId: string,
  tasks: readonly Pick<WorkspaceTaskSummary, "path" | "title">[] = []
): WorkspaceSessionTab[] {
  const titleByPath = new Map(
    tasks.map((task) => [normalizeWorkspaceRelativePath(task.path), task.title.trim()])
  );
  return fileEditorTabs
    .filter((tab) => tab.projectId === projectId && isWorkspaceTaskMarkdownPath(tab.path))
    .map((tab) => {
      const taskTitle = titleByPath.get(normalizeWorkspaceRelativePath(tab.path));
      return {
        id: getFileWorkspaceSessionTabId(tab.path),
        kind: "file" as const,
        path: tab.path,
        name: taskTitle || getFileEditorLeafName(tab.path),
        status: isFileEditorTabDirty(tab) ? "starting" : "idle"
      };
    });
}

export function buildForgeItemModeTabs(
  forgeViewerTabs: readonly ForgeViewerTabState[],
  projectId: string,
  kind: ForgeWorkItemKind
): WorkspaceSessionTab[] {
  return forgeViewerTabs
    .filter((tab) => tab.projectId === projectId && matchesForgeItemModeKind(tab.kind, kind))
    .map((tab) => ({
      id: tab.id,
      kind: "forge" as const,
      forgeKind: tab.kind,
      name: tab.title,
      status: "running" as const
    }));
}

/**
 * Picks the tab to focus when closing one or more tabs: prefers the nearest remaining tab to the right
 * of the closed active tab, then to the left, or null when the active tab is not being closed.
 */
export function getRemainingNeighborTab(
  tabs: readonly WorkspaceSessionTab[],
  closingTabIds: ReadonlySet<string>,
  activeTabId: string | null
): WorkspaceSessionTab | null {
  if (!activeTabId || !closingTabIds.has(activeTabId)) {
    return null;
  }
  const activeIndex = tabs.findIndex((tab) => getWorkspaceSessionTabId(tab) === activeTabId);
  if (activeIndex < 0) {
    return null;
  }
  for (let index = activeIndex + 1; index < tabs.length; index += 1) {
    const candidate = tabs[index];
    if (candidate && !closingTabIds.has(getWorkspaceSessionTabId(candidate))) {
      return candidate;
    }
  }
  for (let index = activeIndex - 1; index >= 0; index -= 1) {
    const candidate = tabs[index];
    if (candidate && !closingTabIds.has(getWorkspaceSessionTabId(candidate))) {
      return candidate;
    }
  }
  return null;
}
