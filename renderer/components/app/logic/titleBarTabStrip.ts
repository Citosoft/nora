import { getFileEditorLeafName } from "@/components/app/logic/fileEditorPath";
import {
  isWorkspaceNoteMarkdownPath,
  isWorkspaceSpecMarkdownPath,
  isWorkspaceTaskMarkdownPath,
  normalizeWorkspaceRelativePath
} from "@/components/app/logic/workspaceNoraPaths";
import { getFileWorkspaceSessionTabId, getWorkspaceSessionTabId } from "@/components/app/logic/workspaceSessionTabs";
import type { BrowserTabState, FileEditorTab, ForgeViewerTabState } from "@/components/app/types";
import type {
  ResolveNaturalTabStripModeInput,
  ResolveSessionTabStripModeInput,
  SessionTabStripMode,
  TitleBarTabMode
} from "@/components/app/types/titleBarTabStrip.types";
import type { WorkspaceSessionTab } from "@/components/app/types/workflow.types";
import type { ForgeWorkItemKind, TerminalSession, WorkspaceTaskSummary } from "@shared/appTypes";

export const TITLE_BAR_TAB_MODES: readonly TitleBarTabMode[] = [
  "threads",
  "bots",
  "terminals",
  "browser",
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
 * Computes the next manual tab-strip override when the user clicks a mode on the tab-strip toggle.
 * Selecting the natural mode returns to auto-following; re-clicking a previewed mode while in a
 * non-tabbed view collapses the preview back to empty.
 */
export function toggleTabStripOverrideMode(
  naturalMode: TitleBarTabMode | null,
  currentOverride: TitleBarTabMode | null,
  requested: TitleBarTabMode
): TitleBarTabMode | null {
  if (requested === naturalMode) {
    return null;
  }
  if (naturalMode === null && currentOverride === requested) {
    return null;
  }
  return requested;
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
  terminals: readonly Pick<TerminalSession, "id" | "name" | "status" | "isBusy">[]
): WorkspaceSessionTab[] {
  return terminals.map((terminal) => ({
    id: terminal.id,
    kind: "terminal" as const,
    name: terminal.name,
    status: terminal.status,
    isBusy: terminal.isBusy
  }));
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
      status: tab.kind === "text" && tab.isReadOnly !== true && tab.content !== tab.savedContent ? "starting" : "idle"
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
        status: tab.kind === "text" && tab.isReadOnly !== true && tab.content !== tab.savedContent ? "starting" : "idle"
      };
    });
}

export function buildForgeItemModeTabs(
  forgeViewerTabs: readonly ForgeViewerTabState[],
  projectId: string,
  kind: ForgeWorkItemKind
): WorkspaceSessionTab[] {
  return forgeViewerTabs
    .filter((tab) => tab.projectId === projectId && tab.kind === kind)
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
