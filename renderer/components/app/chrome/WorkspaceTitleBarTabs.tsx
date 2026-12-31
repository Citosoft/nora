import { useActiveRemoteHost } from "@/components/app/hooks/useRemoteRuntimes";
import { TitleBarBackButton } from "@/components/app/chrome/TitleBarBackButton";
import { useNavigationHistory } from "@/components/app/hooks/useNavigationHistory";
import { useExperience } from "@/components/app/hooks/useExperience";
import { TitleBarTabAddAction } from "@/components/app/chrome/TitleBarTabAddAction";
import { TitleBarTabModeToggle } from "@/components/app/chrome/TitleBarTabModeToggle";
import { TitleBarTabStrip } from "@/components/app/chrome/TitleBarTabStrip";
import { useAppMainCenterContent } from "@/components/app/context/appMainCenterContentContext";
import {
  useWorkspaceSessionPanelActions,
  useWorkspaceSessionPanelData
} from "@/components/app/context/workspaceSessionPanelContext";
import { useWorkspaceSidebarActions, useWorkspaceSidebarRuntime } from "@/components/app/context/workspaceSidebarContext";
import { useActiveTabStripCommands } from "@/components/app/hooks/useActiveTabStripCommands";
import { useCanonicalAppSnapshot } from "@/components/app/hooks/useAppDomainState";
import { useNativeRuntimePorts } from "@/components/app/hooks/useNativeRuntimePorts";
import { useSessionCenterPorts } from "@/components/app/hooks/useSessionCenterPorts";
import { useTabModeRecency } from "@/components/app/hooks/useTabModeRecency";
import { useThreadWorkspaceSnapshot } from "@/components/app/hooks/useThreadWorkspaceSnapshot";
import { useWorkspaceNavigation } from "@/components/app/hooks/useWorkspaceNavigation";
import { useWorkspaceView } from "@/components/app/hooks/useWorkspaceView";
import { isAgentBusyAt } from "@/components/app/logic/agentBusy";
import { matchesForgeItemModeKind } from "@/components/app/logic/forgeViewerTabs";
import { performWorkspaceSessionTabClose } from "@/components/app/logic/performWorkspaceSessionTabClose";
import { popClosedTab, pushClosedTab } from "@/components/app/logic/tabNavigationHistory";
import type { ClosedTabRecord, TabsByMode } from "@/components/app/types/tabNavigationHistory.types";
import { isRunnableTerminalPreset } from "@/components/app/logic/terminalPresets";
import { createQuickTerminalDialogDefaults, createQuickTerminalPayload } from "@/components/app/logic/terminalQuickLaunch";
import { resolvePreferredTerminalShellId } from "@/components/app/logic/terminalShellPreferences";
import { buildThreadSessionTabs } from "@/components/app/logic/thread-workspace/sessionTabs";
import {
  buildBrowserModeTabs,
  buildDocumentModeTabs,
  buildFilesModeTabs,
  buildForgeItemModeTabs,
  buildTaskModeTabs,
  buildTerminalModeTabs,
  filterSessionTabsForMode,
  getAvailableTitleBarTabModes,
  getRemainingNeighborTab,
  isBotChatSessionTab,
  resolveMostRecentTabForMode,
  resolveNaturalTabStripMode,
  resolveTitleBarTabModeTarget
} from "@/components/app/logic/titleBarTabStrip";
import {
  isWorkspaceNoteMarkdownPath,
  isWorkspaceSpecMarkdownPath,
  isWorkspaceTaskMarkdownPath
} from "@/components/app/logic/workspaceNoraPaths";
import { filterFilesModeEditorTabs, resolveActiveFilesModeTab } from "@/components/app/logic/filesCenter";
import { resolveWorkspaceDocumentKindForPath } from "@/components/app/logic/workspace-navigation/documents";
import { availableWorkspaceTools } from "@/components/app/logic/workspace-navigation/tools";
import {
  getActiveWorkspaceSessionTabId,
  getDiffWorkspaceSessionTabId,
  getFileWorkspaceSessionTabId,
  getWorkspaceSessionTabId,
  getWorkspaceSessionTabToFocusAfterClose,
  getWorkspaceSessionTabs
} from "@/components/app/logic/workspaceSessionTabs";
import { TerminalLaunchMenuItems } from "@/components/app/panels/workspace-tools/TerminalLaunchMenuItems";
import { TerminalRenameDialog } from "@/components/app/panels/workspace-tools/TerminalRenameDialog";
import { WorkspacePortsMenu } from "@/components/app/panels/workspace-tools/WorkspacePortsMenu";
import { WorkspaceScriptsMenu } from "@/components/app/panels/workspace-tools/WorkspaceScriptsMenu";
import type { ActiveTabIdsByMode, TitleBarTabMode, WorkspaceTitleBarTabsProps } from "@/components/app/types/titleBarTabStrip.types";
import type { WorkspaceSessionTab } from "@/components/app/types/workflow.types";
import { ContextMenuItem, ContextMenuSeparator } from "@/components/ui/context-menu";
import { trackAnalyticsEvent } from "@/lib/analytics";
import { isGitProject } from "@shared/projectVersionControl";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

function getTabOrderKey(tab: WorkspaceSessionTab): string {
  return `${tab.kind}:${getWorkspaceSessionTabId(tab)}`;
}

function buildBulkDestroyAgentsMessage(agentTabs: WorkspaceSessionTab[]): string {
  const agentCount = agentTabs.length;
  const busyCount = agentTabs.filter((tab) => tab.kind === "agent" && isAgentBusyAt(tab, Date.now())).length;
  const agentLabel = agentCount === 1 ? "agent tab" : "agent tabs";
  const busySentence = busyCount > 0
    ? ` ${busyCount === 1 ? "One agent is" : `${busyCount} agents are`} still working and will be interrupted.`
    : "";
  return `Close ${agentCount} ${agentLabel}? This will stop ${agentCount === 1 ? "that agent" : "those agents"}.${busySentence}`;
}

const MODE_ARIA_LABELS: Readonly<Record<TitleBarTabMode, string>> = {
  threads: "Session tabs",
  bots: "Bot chat tabs",
  terminals: "Workspace terminals",
  browser: "Workspace browser tabs",
  files: "Workspace file tabs",
  documents: "Workspace document tabs",
  tasks: "Workspace task tabs",
  issues: "Workspace issue tabs",
  "merge-requests": "Workspace pull request tabs"
};

/**
 * Single coordinator for the window title-bar tab strip across every workspace mode, with a
 * compact mode switcher that changes the active app mode (updating the sidebar) and brings
 * that mode's most recent tab into view.
 */
export function WorkspaceTitleBarTabs({ obscured, shouldShowProjectSelectorScreen }: WorkspaceTitleBarTabsProps) {
  const {
    taskPanelProps,
    isTaskBoardOpen,
    isSpecBrowserOpen,
    isNoteBrowserOpen,
    noteCenterProps,
    specCenterProps,
    taskCenterProps
  } = useAppMainCenterContent();
  const { forgeItems } = useSessionCenterPorts();
  const data = useWorkspaceSessionPanelData();
  const actions = useWorkspaceSessionPanelActions();
  const sidebarActions = useWorkspaceSidebarActions();
  const { terminalPresets, terminalQuickLaunchDefaults, isCreatingTask } = useWorkspaceSidebarRuntime();
  const snapshot = useCanonicalAppSnapshot();
  const native = useNativeRuntimePorts();
  const threadState = useThreadWorkspaceSnapshot(native.store);
  const remoteOpen = useActiveRemoteHost() !== null;
  const { route, openTool, closeTool, selectSidebarMode, preferences, setPreferences } = useWorkspaceNavigation();
  const workspace = data.workspace;
  const projectId = workspace?.project.id ?? null;
  const { view, updateView } = useWorkspaceView(projectId ?? "");

  const [closingTerminalIds, setClosingTerminalIds] = useState<string[]>([]);
  const [renamingTerminalId, setRenamingTerminalId] = useState<string | null>(null);
  const sessionTabOrderRef = useRef<string[]>([]);

  useEffect(() => {
    sessionTabOrderRef.current = [];
    setClosingTerminalIds([]);
    setRenamingTerminalId(null);
  }, [projectId]);

  useEffect(() => {
    const activeIds = new Set((workspace?.terminals ?? []).map((terminal) => terminal.id));
    setClosingTerminalIds((current) => {
      const next = current.filter((id) => activeIds.has(id));
      return next.length === current.length ? current : next;
    });
  }, [workspace?.terminals]);

  const filesModeEditorTabs = useMemo(
    () => (projectId ? filterFilesModeEditorTabs(data.fileEditorState?.tabs ?? [], projectId) : []),
    [data.fileEditorState?.tabs, projectId]
  );
  const activeFilesModeTab = resolveActiveFilesModeTab(filesModeEditorTabs, data.fileEditorState?.activePath);
  const expandedDiffPath = data.isDiffExpanded
    ? (data.isFullDiffExpanded ? "__all_changes__" : (data.selectedDiffChange ? data.selectedDiffChange.path : null))
    : null;
  const nativeWorkspaceId = threadState.boot.workspaces.find((entry) => entry.id === projectId)?.id;
  const openDocuments = useMemo(
    () => threadState.layout.documents.filter((entry) => entry.workspaceId === nativeWorkspaceId && threadState.layout.openIds.includes(entry.id)),
    [nativeWorkspaceId, threadState.layout.documents, threadState.layout.openIds]
  );

  const orderedSessionTabs = useMemo(() => {
    // Files, diffs, issues, PRs and CI runs have their own strips; the thread strip keeps threads and split views.
    const toolTabs = getWorkspaceSessionTabs(workspace, data.browserTabs, [], data.splitViews, [], null);
    const combined: WorkspaceSessionTab[] = [
      ...buildThreadSessionTabs(threadState, openDocuments, nativeWorkspaceId ?? null),
      ...toolTabs.filter((entry) => entry.kind === "view")
    ];
    if (!combined.length) {
      sessionTabOrderRef.current = [];
      return combined;
    }
    const keyed = combined.map((tab) => ({ key: getTabOrderKey(tab), tab }));
    const byKey = new Map(keyed.map((entry) => [entry.key, entry.tab]));
    const existingOrder = sessionTabOrderRef.current.filter((key) => byKey.has(key));
    const newKeys = keyed.map((entry) => entry.key).filter((key) => !existingOrder.includes(key));
    const nextOrder = [...existingOrder, ...newKeys];
    sessionTabOrderRef.current = nextOrder;
    return nextOrder.map((key) => byKey.get(key)).filter((tab): tab is WorkspaceSessionTab => Boolean(tab));
  }, [
    data.browserTabs,
    data.splitViews,
    nativeWorkspaceId,
    openDocuments,
    threadState,
    workspace
  ]);

  const threadsTabs = useMemo(() => filterSessionTabsForMode(orderedSessionTabs, "threads"), [orderedSessionTabs]);
  const botsTabs = useMemo(() => filterSessionTabsForMode(orderedSessionTabs, "bots"), [orderedSessionTabs]);
  const expandedDiffCount = data.isFullDiffExpanded ? (snapshot?.changes.length ?? 0) : undefined;
  const filesTabs = useMemo(
    () => buildFilesModeTabs(filesModeEditorTabs, expandedDiffPath, expandedDiffCount),
    [expandedDiffCount, expandedDiffPath, filesModeEditorTabs]
  );
  // Mirrors resolveFilesCenterView: the diff shows while it is the active content or no file is open.
  const filesShowDiff = Boolean(expandedDiffPath) && (data.activeWorkspaceContentTab === "diff" || !activeFilesModeTab);
  const filesActiveTabId = filesShowDiff && expandedDiffPath
    ? getDiffWorkspaceSessionTabId(expandedDiffPath)
    : activeFilesModeTab ? getFileWorkspaceSessionTabId(activeFilesModeTab.path) : null;
  const visibleTerminals = useMemo(
    () => (workspace?.terminals ?? []).filter((terminal) => !closingTerminalIds.includes(terminal.id)),
    [closingTerminalIds, workspace?.terminals]
  );
  const terminalTabs = useMemo(() => buildTerminalModeTabs(visibleTerminals), [visibleTerminals]);
  const projectBrowserTabs = useMemo(
    () => (projectId ? data.browserTabs.filter((tab) => tab.projectId === projectId) : []),
    [data.browserTabs, projectId]
  );
  const browserTabs = useMemo(
    () => (projectId ? buildBrowserModeTabs(data.browserTabs, projectId) : []),
    [data.browserTabs, projectId]
  );
  const projectDocumentTabs = useMemo(
    () => (projectId
      ? (data.fileEditorState?.tabs ?? []).filter(
          (tab) => tab.projectId === projectId && (isWorkspaceNoteMarkdownPath(tab.path) || isWorkspaceSpecMarkdownPath(tab.path))
        )
      : []),
    [data.fileEditorState?.tabs, projectId]
  );
  const documentTabs = useMemo(
    () => (projectId ? buildDocumentModeTabs(data.fileEditorState?.tabs ?? [], projectId) : []),
    [data.fileEditorState?.tabs, projectId]
  );
  const projectTaskTabs = useMemo(
    () => (projectId
      ? (data.fileEditorState?.tabs ?? []).filter(
          (tab) => tab.projectId === projectId && isWorkspaceTaskMarkdownPath(tab.path)
        )
      : []),
    [data.fileEditorState?.tabs, projectId]
  );
  const projectTaskSummaries = projectId ? (taskCenterProps.workspaceTasks[projectId]?.tasks ?? []) : [];
  const taskTabs = useMemo(
    () => (projectId ? buildTaskModeTabs(data.fileEditorState?.tabs ?? [], projectId, projectTaskSummaries) : []),
    [data.fileEditorState?.tabs, projectId, projectTaskSummaries]
  );
  const issueTabs = useMemo(
    () => (projectId ? buildForgeItemModeTabs(data.forgeViewerTabs, projectId, "issue") : []),
    [data.forgeViewerTabs, projectId]
  );
  const mergeRequestTabs = useMemo(
    () => (projectId ? buildForgeItemModeTabs(data.forgeViewerTabs, projectId, "pull_request") : []),
    [data.forgeViewerTabs, projectId]
  );

  const activeToolTabId = getActiveWorkspaceSessionTabId({
    activeViewId: data.activeView?.id ?? null,
    activeWorkspaceContentTab: null,
    activeFileEditorPath: null,
    expandedDiffPath: null,
    activeForgeViewerTabId: null,
    activeBrowserTabId: null,
    activeAgentId: data.agent?.id ?? null,
    activeTerminalId: null
  });
  const showNativeThread = !!threadState.layout.activeId && !data.activeView;
  const sessionActiveTabId = showNativeThread ? threadState.layout.activeId : activeToolTabId;
  const activeSessionTab = sessionActiveTabId
    ? orderedSessionTabs.find((tab) => getWorkspaceSessionTabId(tab) === sessionActiveTabId) ?? null
    : null;
  const hasActiveSessionItem = Boolean(
    threadState.layout.activeId || data.activeView
  );

  const experience = useExperience();
  const routeTool = route && route.projectId === projectId ? route.tool : null;
  const naturalMode = resolveNaturalTabStripMode({
    hasActiveWorkspace: Boolean(workspace),
    obscured,
    routeTool,
    sidebarMode: preferences.sidebarMode,
    hasActiveSessionItem,
    activeIsBotChat: activeSessionTab ? isBotChatSessionTab(activeSessionTab) : false
  });

  const displayMode: TitleBarTabMode | null = naturalMode;

  const selectedTerminal = visibleTerminals.find((terminal) => terminal.id === view.terminalId) ?? visibleTerminals.at(-1) ?? null;
  const focusedBrowserTab = routeTool === "browser" && data.browserTab?.projectId === projectId ? data.browserTab : null;
  const selectedBrowserTab = focusedBrowserTab ?? projectBrowserTabs.find((tab) => tab.id === view.browserTabId) ?? projectBrowserTabs.at(-1) ?? null;
  const currentDocumentTab = projectDocumentTabs.find((tab) => tab.path === data.fileEditorState?.activePath);
  const selectedDocumentTab = projectDocumentTabs.find((tab) => tab.path === view.documentPath) ?? currentDocumentTab ?? projectDocumentTabs.at(-1) ?? null;
  const selectedTaskTab = view.taskPath
    ? projectTaskTabs.find((tab) => tab.path === view.taskPath) ?? null
    : null;
  const activeIssueTab = data.forgeViewerTab?.projectId === projectId && matchesForgeItemModeKind(data.forgeViewerTab.kind, "issue")
    ? data.forgeViewerTab : null;
  const activeMergeRequestTab = data.forgeViewerTab?.projectId === projectId && matchesForgeItemModeKind(data.forgeViewerTab.kind, "pull_request")
    ? data.forgeViewerTab : null;

  const tabsByMode = useMemo<TabsByMode>(() => ({
    threads: threadsTabs,
    bots: botsTabs,
    terminals: terminalTabs,
    browser: browserTabs,
    files: filesTabs,
    documents: documentTabs,
    tasks: taskTabs,
    issues: issueTabs,
    "merge-requests": mergeRequestTabs
  }), [botsTabs, browserTabs, documentTabs, filesTabs, issueTabs, mergeRequestTabs, taskTabs, terminalTabs, threadsTabs]);
  const displayedTabs = displayMode ? tabsByMode[displayMode] : [];

  const displayedActiveTabId = useMemo(() => {
    switch (displayMode) {
      case "threads":
      case "bots":
        return sessionActiveTabId;
      case "terminals":
        return selectedTerminal?.id ?? null;
      case "browser":
        return selectedBrowserTab?.id ?? null;
      case "files":
        return filesActiveTabId;
      case "documents":
        return selectedDocumentTab ? getFileWorkspaceSessionTabId(selectedDocumentTab.path) : null;
      case "tasks":
        return selectedTaskTab ? getFileWorkspaceSessionTabId(selectedTaskTab.path) : null;
      case "issues":
        return activeIssueTab?.id ?? null;
      case "merge-requests":
        return activeMergeRequestTab?.id ?? null;
      case null:
        return null;
    }
  }, [activeIssueTab?.id, activeMergeRequestTab?.id, displayMode, filesActiveTabId, selectedBrowserTab?.id, selectedDocumentTab, selectedTaskTab, selectedTerminal?.id, sessionActiveTabId]);

  const activeTabIdsByMode = useMemo<ActiveTabIdsByMode>(() => ({
    threads: naturalMode === "threads" ? sessionActiveTabId : null,
    bots: naturalMode === "bots" ? sessionActiveTabId : null,
    terminals: view.terminalId && visibleTerminals.some((terminal) => terminal.id === view.terminalId)
      ? view.terminalId
      : null,
    browser: focusedBrowserTab?.id
      ?? (view.browserTabId && projectBrowserTabs.some((tab) => tab.id === view.browserTabId) ? view.browserTabId : null),
    files: filesActiveTabId,
    documents: view.documentPath && projectDocumentTabs.some((tab) => tab.path === view.documentPath)
      ? getFileWorkspaceSessionTabId(view.documentPath)
      : null,
    tasks: selectedTaskTab ? getFileWorkspaceSessionTabId(selectedTaskTab.path) : null,
    issues: activeIssueTab?.id ?? null,
    "merge-requests": activeMergeRequestTab?.id ?? null
  }), [
    activeIssueTab?.id,
    activeMergeRequestTab?.id,
    filesActiveTabId,
    focusedBrowserTab?.id,
    naturalMode,
    projectBrowserTabs,
    projectDocumentTabs,
    selectedTaskTab,
    sessionActiveTabId,
    view.browserTabId,
    view.documentPath,
    view.terminalId,
    visibleTerminals
  ]);

  const { getRecentTabIds, recordSelection } = useTabModeRecency({
    projectId,
    activeMode: displayMode,
    activeTabId: displayedActiveTabId,
    activeTabIdsByMode
  });

  const dismissCenterOverlay = useCallback((): void => {
    if (taskPanelProps) taskPanelProps.onClose();
    if (isTaskBoardOpen) taskCenterProps.onClose();
    if (isSpecBrowserOpen) specCenterProps.onClose();
    if (isNoteBrowserOpen) noteCenterProps.onClose();
  }, [isNoteBrowserOpen, isSpecBrowserOpen, isTaskBoardOpen, noteCenterProps, specCenterProps, taskCenterProps, taskPanelProps]);

  /** Shows a Files-mode tab in the Files center; callers decide whether to switch into Files mode. */
  const showFilesTab = useCallback((tab: WorkspaceSessionTab): void => {
    if (tab.kind === "file") {
      actions.onExitSplitView();
      actions.onFocusFileEditorTab(tab.path);
    } else if (tab.kind === "diff") {
      actions.onExitSplitView();
      actions.onSetActiveWorkspaceContentTab("diff");
    }
  }, [actions]);

  const selectSessionTab = useCallback((tab: WorkspaceSessionTab): void => {
    if (tab.kind === "file" || tab.kind === "diff") {
      showFilesTab(tab);
      if (routeTool !== "files" && projectId) openTool(projectId, "files");
      return;
    }
    if (route) {
      closeTool();
    }
    if (isBotChatSessionTab(tab)) {
      if (preferences.sidebarMode !== "bots") {
        setPreferences((current) => ({ ...current, sidebarMode: "bots" }));
      }
      actions.onExitSplitView();
      actions.onSetActiveWorkspaceContentTab(null);
      native.store.focusDocument(tab.id);
      return;
    }
    if (preferences.sidebarMode === "bots") {
      setPreferences((current) => ({ ...current, sidebarMode: "threads" }));
    }
    if (tab.kind === "thread") {
      actions.onExitSplitView();
      actions.onSetActiveWorkspaceContentTab(null);
      native.store.focusDocument(tab.id);
      return;
    }
    native.store.deactivate();
    switch (tab.kind) {
      case "agent":
        actions.onSetActiveWorkspaceContentTab(null);
        actions.onExitSplitView();
        actions.onFocusAgent(tab.id);
        return;
      case "terminal":
        actions.onSetActiveWorkspaceContentTab(null);
        actions.onExitSplitView();
        actions.onFocusTerminal(tab.id);
        return;
      case "browser":
        actions.onSetActiveWorkspaceContentTab(null);
        actions.onExitSplitView();
        actions.onFocusBrowserTab(tab.id);
        return;
      case "forge":
        actions.onSetActiveWorkspaceContentTab(null);
        actions.onExitSplitView();
        actions.onFocusForgeViewerTab(tab.id);
        return;
      case "view":
        actions.onSetActiveWorkspaceContentTab(null);
        actions.onFocusView(tab.id);
        return;
    }
  }, [actions, closeTool, native.store, openTool, preferences.sidebarMode, projectId, route, routeTool, setPreferences, showFilesTab]);

  const focusTabForMode = useCallback((
    mode: TitleBarTabMode,
    tab: WorkspaceSessionTab,
    options?: { syncSidebarMode?: boolean }
  ): void => {
    recordSelection(mode, getWorkspaceSessionTabId(tab));
    switch (mode) {
      case "threads":
        if (options?.syncSidebarMode && preferences.sidebarMode !== "threads") {
          setPreferences((current) => ({ ...current, sidebarMode: "threads" }));
          trackAnalyticsEvent({ name: "view.opened", properties: { view: "sidebar:threads" } });
        }
        dismissCenterOverlay();
        selectSessionTab(tab);
        return;
      case "bots":
        if (options?.syncSidebarMode && preferences.sidebarMode !== "bots") {
          trackAnalyticsEvent({ name: "view.opened", properties: { view: "sidebar:bots" } });
        }
        dismissCenterOverlay();
        selectSessionTab(tab);
        return;
      case "terminals":
        updateView({ terminalId: tab.id });
        if (routeTool !== "terminals" && projectId) openTool(projectId, "terminals");
        return;
      case "browser":
        updateView({ browserTabId: tab.id });
        actions.onFocusBrowserTab(tab.id);
        if (routeTool !== "browser" && projectId) openTool(projectId, "browser");
        return;
      case "files":
        showFilesTab(tab);
        if (routeTool !== "files" && projectId) openTool(projectId, "files");
        return;
      case "documents":
        if (tab.kind === "file") {
          const documentKind = resolveWorkspaceDocumentKindForPath(tab.path);
          updateView({ documentPath: tab.path, ...(documentKind ? { documentKind } : {}) });
          actions.onFocusFileEditorTab(tab.path);
          if (routeTool !== "documents" && projectId) openTool(projectId, "documents");
        }
        return;
      case "tasks":
        if (tab.kind === "file") {
          updateView({ taskPath: tab.path });
          actions.onFocusFileEditorTab(tab.path);
          if (routeTool !== "tasks" && projectId) openTool(projectId, "tasks");
        }
        return;
      case "issues":
        actions.onFocusForgeViewerTab(tab.id);
        if (routeTool !== "issues" && projectId) openTool(projectId, "issues");
        return;
      case "merge-requests":
        actions.onFocusForgeViewerTab(tab.id);
        if (routeTool !== "merge-requests" && projectId) openTool(projectId, "merge-requests");
        return;
    }
  }, [
    actions,
    dismissCenterOverlay,
    openTool,
    preferences.sidebarMode,
    projectId,
    recordSelection,
    routeTool,
    selectSessionTab,
    setPreferences,
    showFilesTab,
    updateView
  ]);

  const handleSelectTab = useCallback((tab: WorkspaceSessionTab): void => {
    if (!displayMode) {
      return;
    }
    focusTabForMode(displayMode, tab);
  }, [displayMode, focusTabForMode]);

  const handleSwitchTabMode = useCallback((mode: TitleBarTabMode): void => {
    if (!projectId) {
      return;
    }
    const target = resolveTitleBarTabModeTarget(mode);
    const alreadyInTargetAppMode = target.kind === "sidebar-mode"
      ? routeTool === null && preferences.sidebarMode === target.sidebarMode && !obscured
      : routeTool === target.tool;
    if (alreadyInTargetAppMode && displayedActiveTabId !== null) {
      return;
    }

    const preferredTabIdByMode: Record<TitleBarTabMode, string | null> = {
      threads:
        threadState.layout.activeId && threadsTabs.some((tab) => getWorkspaceSessionTabId(tab) === threadState.layout.activeId)
          ? threadState.layout.activeId
          : activeSessionTab && !isBotChatSessionTab(activeSessionTab)
            ? sessionActiveTabId
            : null,
      bots:
        threadState.layout.activeId && botsTabs.some((tab) => getWorkspaceSessionTabId(tab) === threadState.layout.activeId)
          ? threadState.layout.activeId
          : null,
      terminals: selectedTerminal?.id ?? null,
      browser: selectedBrowserTab?.id ?? null,
      files: filesActiveTabId,
      documents: selectedDocumentTab ? getFileWorkspaceSessionTabId(selectedDocumentTab.path) : null,
      tasks: selectedTaskTab ? getFileWorkspaceSessionTabId(selectedTaskTab.path) : null,
      issues: activeIssueTab?.id ?? null,
      "merge-requests": activeMergeRequestTab?.id ?? null
    };

    const mostRecentTab = resolveMostRecentTabForMode(
      tabsByMode[mode],
      getRecentTabIds(mode),
      preferredTabIdByMode[mode]
    );

    if (mostRecentTab) {
      focusTabForMode(mode, mostRecentTab, { syncSidebarMode: true });
      return;
    }

    if (target.kind === "sidebar-mode") {
      dismissCenterOverlay();
      actions.onExitSplitView();
      actions.onSetActiveWorkspaceContentTab(null);
      selectSidebarMode(target.sidebarMode);
      return;
    }

    openTool(projectId, target.tool);
  }, [
    actions,
    activeIssueTab?.id,
    activeMergeRequestTab?.id,
    activeSessionTab,
    botsTabs,
    dismissCenterOverlay,
    displayedActiveTabId,
    filesActiveTabId,
    focusTabForMode,
    getRecentTabIds,
    obscured,
    openTool,
    preferences.sidebarMode,
    projectId,
    routeTool,
    selectSidebarMode,
    selectedBrowserTab?.id,
    selectedDocumentTab,
    selectedTaskTab,
    selectedTerminal?.id,
    sessionActiveTabId,
    tabsByMode,
    threadState.layout.activeId,
    threadsTabs
  ]);

  const closeSessionTab = useCallback((tab: WorkspaceSessionTab): void => {
    const closedStableId = getWorkspaceSessionTabId(tab);
    const closingActive = closedStableId === sessionActiveTabId;
    const tabToFocusAfter = closingActive
      ? getWorkspaceSessionTabToFocusAfterClose(displayedTabs, closedStableId)
      : null;
    const refocusNeighborAfterClose = (): void => {
      if (!closingActive) {
        return;
      }
      if (!tabToFocusAfter) {
        if (tab.kind === "thread") {
          window.setTimeout(() => {
            native.store.deactivate();
          }, 0);
        }
        return;
      }
      window.setTimeout(() => {
        selectSessionTab(tabToFocusAfter);
      }, 0);
    };

    performWorkspaceSessionTabClose(tab, {
      closeThread: (id) => native.store.closeDocument(id),
      closeAgent: (agentId) => {
        if (tab.kind === "agent" && !window.confirm(`Close "${tab.name}"? Any running process in this agent session will stop.`)) {
          return;
        }
        void actions.onDestroyAgent(agentId).then((result) => {
          if (result) refocusNeighborAfterClose();
        });
      },
      closeTerminal: (sessionId) => {
        void actions.onDestroyTerminal(sessionId).then((result) => {
          if (result) refocusNeighborAfterClose();
        });
      },
      closeBrowser: (tabId) => actions.onCloseBrowserTab(tabId),
      closeForge: (tabId) => actions.onCloseForgeViewerTab(tabId),
      deleteSplitView: (viewId) => {
        void actions.onDeleteViewById(viewId).then((deleted) => {
          if (deleted) refocusNeighborAfterClose();
        });
      },
      closeFileEditorAtPath: (pathName) => actions.onCloseFileEditorTab(pathName),
      closeDiff: () => {
        actions.onSetActiveWorkspaceContentTab(activeFilesModeTab ? "file" : null);
        if (data.isFullDiffExpanded) {
          actions.onCloseFullDiff();
        } else {
          actions.onCloseExpandedDiff();
        }
      }
    });

    if (tab.kind === "agent" || tab.kind === "terminal" || tab.kind === "view") {
      return;
    }
    refocusNeighborAfterClose();
  }, [actions, activeFilesModeTab, data.isFullDiffExpanded, displayedTabs, native.store, selectSessionTab, sessionActiveTabId]);

  const handleCloseMany = useCallback((targets: WorkspaceSessionTab[]): void => {
    if (!targets.length) {
      return;
    }
    if (displayMode === "terminals") {
      const targetIds = targets.map((tab) => tab.id);
      const neighbor = getRemainingNeighborTab(terminalTabs, new Set(targetIds), selectedTerminal?.id ?? null);
      setClosingTerminalIds((current) => [...new Set([...current, ...targetIds])]);
      if (neighbor) {
        updateView({ terminalId: neighbor.id });
      }
      for (const id of targetIds) {
        void sidebarActions.onDestroyTerminal(id)
          .then((result) => {
            if (!result) setClosingTerminalIds((current) => current.filter((entry) => entry !== id));
          })
          .catch(() => {
            setClosingTerminalIds((current) => current.filter((entry) => entry !== id));
          });
      }
      return;
    }
    if (displayMode === "browser") {
      const closingIds = new Set(targets.map((tab) => tab.id));
      const neighbor = getRemainingNeighborTab(browserTabs, closingIds, selectedBrowserTab?.id ?? null);
      for (const target of targets) {
        actions.onCloseBrowserTab(target.id);
      }
      if (neighbor) {
        updateView({ browserTabId: neighbor.id });
        actions.onFocusBrowserTab(neighbor.id);
      }
      return;
    }
    if (displayMode === "files") {
      const closingIds = new Set(targets.map(getWorkspaceSessionTabId));
      const neighbor = getRemainingNeighborTab(filesTabs, closingIds, filesActiveTabId);
      for (const target of targets) {
        if (target.kind === "file") {
          actions.onCloseFileEditorTab(target.path);
        } else if (target.kind === "diff") {
          if (data.isFullDiffExpanded) actions.onCloseFullDiff();
          else actions.onCloseExpandedDiff();
        }
      }
      if (neighbor) showFilesTab(neighbor);
      return;
    }
    if (displayMode === "documents") {
      const fileTargets = targets.filter((tab): tab is Extract<WorkspaceSessionTab, { kind: "file" }> => tab.kind === "file");
      if (!fileTargets.length) return;
      const activeDocId = selectedDocumentTab ? getFileWorkspaceSessionTabId(selectedDocumentTab.path) : null;
      const closingIds = new Set(fileTargets.map((tab) => tab.id));
      const neighbor = getRemainingNeighborTab(documentTabs, closingIds, activeDocId);
      for (const target of fileTargets) {
        actions.onCloseFileEditorTab(target.path);
      }
      if (neighbor?.kind === "file") {
        updateView({ documentPath: neighbor.path });
        actions.onFocusFileEditorTab(neighbor.path);
      } else if (activeDocId && closingIds.has(activeDocId)) {
        updateView({ documentPath: null });
      }
      return;
    }
    if (displayMode === "tasks") {
      const fileTargets = targets.filter((tab): tab is Extract<WorkspaceSessionTab, { kind: "file" }> => tab.kind === "file");
      if (!fileTargets.length) return;
      const activeTaskId = selectedTaskTab ? getFileWorkspaceSessionTabId(selectedTaskTab.path) : null;
      const closingIds = new Set(fileTargets.map((tab) => tab.id));
      const neighbor = getRemainingNeighborTab(taskTabs, closingIds, activeTaskId);
      for (const target of fileTargets) {
        actions.onCloseFileEditorTab(target.path);
      }
      if (neighbor?.kind === "file") {
        updateView({ taskPath: neighbor.path });
        actions.onFocusFileEditorTab(neighbor.path);
      } else if (activeTaskId && closingIds.has(activeTaskId)) {
        updateView({ taskPath: null });
      }
      return;
    }
    if (displayMode === "issues" || displayMode === "merge-requests") {
      const modeTabs = displayMode === "issues" ? issueTabs : mergeRequestTabs;
      const activeTab = displayMode === "issues" ? activeIssueTab : activeMergeRequestTab;
      const closingIds = new Set(targets.map((tab) => tab.id));
      const neighbor = getRemainingNeighborTab(modeTabs, closingIds, activeTab?.id ?? null);
      for (const target of targets) {
        actions.onCloseForgeViewerTab(target.id);
      }
      if (neighbor) {
        actions.onFocusForgeViewerTab(neighbor.id);
      } else if (activeTab && closingIds.has(activeTab.id)) {
        forgeItems.showList();
      }
      return;
    }
    if (targets.length === 1) {
      const target = targets[0];
      if (target) closeSessionTab(target);
      return;
    }
    const agentTargets = targets.filter((tab) => tab.kind === "agent");
    if (agentTargets.length > 0 && !window.confirm(buildBulkDestroyAgentsMessage(agentTargets))) {
      return;
    }
    targets.filter((tab) => tab.kind !== "agent").forEach(closeSessionTab);
    if (!agentTargets.length) return;
    const activeAgent = agentTargets.find((tab) => getWorkspaceSessionTabId(tab) === sessionActiveTabId) ?? null;
    const neighbor = activeAgent
      ? getWorkspaceSessionTabToFocusAfterClose(displayedTabs, getWorkspaceSessionTabId(activeAgent))
      : null;
    void Promise.all(agentTargets.map((tab) => actions.onDestroyAgent(tab.id))).then(() => {
      if (neighbor) {
        window.setTimeout(() => selectSessionTab(neighbor), 0);
      }
    });
  }, [
    actions,
    activeIssueTab,
    activeMergeRequestTab,
    browserTabs,
    closeSessionTab,
    data.isFullDiffExpanded,
    displayMode,
    displayedTabs,
    documentTabs,
    filesActiveTabId,
    filesTabs,
    forgeItems,
    issueTabs,
    mergeRequestTabs,
    selectSessionTab,
    selectedBrowserTab?.id,
    selectedDocumentTab,
    selectedTaskTab,
    selectedTerminal?.id,
    sessionActiveTabId,
    showFilesTab,
    sidebarActions,
    taskTabs,
    terminalTabs,
    updateView
  ]);

  const closedTabsRef = useRef<ClosedTabRecord[]>([]);

  const recordClosedTabs = useCallback((targets: WorkspaceSessionTab[]): void => {
    for (const tab of targets) {
      if (tab.kind === "thread") {
        const doc = threadState.layout.documents.find((entry) => entry.id === tab.id);
        const conversationId = doc?.target.kind === "thread" ? doc.target.conversationId : undefined;
        if (conversationId) {
          closedTabsRef.current = pushClosedTab(closedTabsRef.current, { kind: "native-thread", id: conversationId, label: tab.name, conversationId });
        }
      } else if (tab.kind === "file") {
        closedTabsRef.current = pushClosedTab(closedTabsRef.current, { kind: "file", id: tab.path, label: tab.name, path: tab.path });
      } else if (tab.kind === "browser") {
        const browserTab = data.browserTabs.find((entry) => entry.id === tab.id);
        const url = browserTab ? browserTab.history[browserTab.historyIndex] : undefined;
        closedTabsRef.current = pushClosedTab(closedTabsRef.current, { kind: "browser", id: tab.id, label: tab.name, url });
      } else if (tab.kind === "terminal") {
        closedTabsRef.current = pushClosedTab(closedTabsRef.current, { kind: "terminal", id: tab.id, label: tab.name });
      }
    }
  }, [threadState.layout.documents]);

  const handleReopenClosedTab = useCallback((): void => {
    const popped = popClosedTab(closedTabsRef.current);
    closedTabsRef.current = popped.stack;
    const record = popped.record;
    if (!record || !projectId) return;
    if (record.kind === "native-thread" && record.conversationId) {
      native.store.openThread(record.conversationId);
      closeTool();
      setPreferences((current) => ({ ...current, sidebarMode: "threads" }));
      return;
    }
    if (record.kind === "file" && record.path) {
      void actions.onOpenFileEditor(record.path);
      return;
    }
    if (record.kind === "browser") {
      sidebarActions.onOpenWorkspaceBrowser(projectId, record.url ?? "about:blank");
      return;
    }
    if (record.kind === "terminal") {
      const preferredShellId = resolvePreferredTerminalShellId(data.terminalShells);
      void sidebarActions.onLaunchWorkspaceTerminal(
        projectId,
        createQuickTerminalPayload(preferredShellId, terminalQuickLaunchDefaults)
      );
    }
  }, [actions, closeTool, data.terminalShells, native.store, projectId, setPreferences, sidebarActions, terminalQuickLaunchDefaults]);

  const handleCloseTab = useCallback((tab: WorkspaceSessionTab): void => {
    recordClosedTabs([tab]);
    handleCloseMany([tab]);
  }, [handleCloseMany, recordClosedTabs]);

  const hideMobileOverlay = preferences.sidebarMode === "mobile" && !routeTool && !hasActiveSessionItem;
  const mustShowToolStrip =
    naturalMode === "browser" ||
    naturalMode === "terminals" ||
    naturalMode === "files" ||
    naturalMode === "documents" ||
    naturalMode === "tasks" ||
    naturalMode === "issues" ||
    naturalMode === "merge-requests";
  const shouldRenderStrip = Boolean(workspace) && !remoteOpen && !shouldShowProjectSelectorScreen && !hideMobileOverlay && (data.showSessionTabs || mustShowToolStrip);

  const tools = workspace ? availableWorkspaceTools(isGitProject(workspace.project), experience) : [];
  const history = useNavigationHistory({
    projectId,
    tools,
    tabsByMode,
    routeTool,
    globalHome: shouldShowProjectSelectorScreen && !routeTool,
    overlayOpen: obscured && !shouldShowProjectSelectorScreen && !routeTool,
    preferences,
    obsidianPath: view.documentKind === "obsidian" ? view.documentPath : undefined,
    activeMode: !routeTool && activeSessionTab ? (isBotChatSessionTab(activeSessionTab) ? "bots" : "threads") : displayMode,
    activeTabId: routeTool ? displayedActiveTabId : activeSessionTab ? sessionActiveTabId : null,
    focusTab: (mode, tab) => focusTabForMode(mode, tab, { syncSidebarMode: true }),
    dismissOverlay: dismissCenterOverlay,
    showForgeList: forgeItems.showList
  });
  // While another computer is open, its own tabs and Back button take this place in the title bar.
  const backButton = remoteOpen ? null : <TitleBarBackButton navigateBack={history.navigateBack} />;

  useActiveTabStripCommands({
    ...history,
    active: shouldRenderStrip && displayMode !== null,
    tabs: displayedTabs,
    activeTabId: displayedActiveTabId,
    onSelect: handleSelectTab,
    onClose: handleCloseTab,
    onReopenClosed: handleReopenClosedTab
  });

  if (!shouldRenderStrip || !workspace || !projectId) {
    return backButton;
  }

  const availableModes = getAvailableTitleBarTabModes(tools);
  const counts: Record<TitleBarTabMode, number> = {
    threads: threadsTabs.length,
    bots: botsTabs.length,
    terminals: terminalTabs.length,
    browser: browserTabs.length,
    files: filesTabs.length,
    documents: documentTabs.length,
    tasks: taskTabs.length,
    issues: issueTabs.length,
    "merge-requests": mergeRequestTabs.length
  };
  const preferredTerminalShellId = resolvePreferredTerminalShellId(data.terminalShells);
  const renamingTerminal = renamingTerminalId
    ? workspace.terminals.find((terminal) => terminal.id === renamingTerminalId) ?? null
    : null;

  const terminalLaunchMenuItems = (
    <TerminalLaunchMenuItems
      workspace={workspace}
      focusedProjectId={snapshot?.project?.id ?? null}
      terminalShells={snapshot?.terminalShells ?? []}
      preferredShellId={resolvePreferredTerminalShellId(snapshot?.terminalShells ?? [])}
      terminalQuickLaunchDefaults={terminalQuickLaunchDefaults}
      runnableGlobalTerminalPresets={terminalPresets.filter(isRunnableTerminalPreset)}
      onFocusWorkspace={sidebarActions.onFocusWorkspace}
      onLaunchWorkspaceTerminal={sidebarActions.onLaunchWorkspaceTerminal}
      onOpenCreateTerminal={sidebarActions.onOpenCreateTerminal}
      onOpenWorkspaceTerminalPresets={sidebarActions.onOpenWorkspaceTerminalPresets}
    />
  );

  const endActions = displayMode === "terminals" ? (
    <>
      <WorkspaceScriptsMenu workspace={workspace} />
      <WorkspacePortsMenu projectId={projectId} terminalId={selectedTerminal?.id} />
    </>
  ) : displayMode === "browser" ? (
    <WorkspacePortsMenu projectId={projectId} />
  ) : null;

  const renderTabContextMenuPrefix = displayMode === "terminals"
    ? (tab: WorkspaceSessionTab) => {
        const terminal = workspace.terminals.find((entry) => entry.id === tab.id);
        if (!terminal) return null;
        return (
          <>
            <ContextMenuItem onSelect={() => setRenamingTerminalId(terminal.id)}>Rename</ContextMenuItem>
            <div className="space-y-1 border-y border-border/60 px-3 py-2 text-[10px] text-muted-foreground">
              <p className="break-all">{terminal.currentWorkingDirectory ?? terminal.workspace}</p>
              <p>{terminal.shellLabel} · {terminal.status} · PID {terminal.pid ?? "—"}</p>
              {terminal.branch && <p>{terminal.branch}</p>}
            </div>
            <ContextMenuSeparator />
          </>
        );
      }
    : undefined;

  return (
    <>
      {backButton}
      <TitleBarTabStrip
        tabs={displayedTabs}
        activeTabId={displayedActiveTabId}
        ariaLabel={displayMode ? MODE_ARIA_LABELS[displayMode] : "Tab strip"}
        onSelect={handleSelectTab}
        onClose={handleCloseTab}
        onCloseMany={handleCloseMany}
        leadingAction={(
          <TitleBarTabModeToggle
            activeMode={displayMode}
            availableModes={availableModes}
            counts={counts}
            onSelect={handleSwitchTabMode}
          />
        )}
        renderTabContextMenuPrefix={renderTabContextMenuPrefix}
        addAction={(
          <TitleBarTabAddAction
            mode={displayMode}
            onCreateThread={() => {
              if (route) closeTool();
              if (preferences.sidebarMode === "bots") setPreferences((current) => ({ ...current, sidebarMode: "threads" }));
              actions.onExitSplitView();
              actions.onCreateInWorkspace({});
            }}
            onCreateTerminalFromDefaults={() => {
              if (!preferredTerminalShellId) return;
              actions.onExitSplitView();
              actions.onLaunchTerminalFromDefaults(createQuickTerminalPayload(preferredTerminalShellId, data.terminalQuickLaunchDefaults));
            }}
            onCreateTerminal={() => {
              actions.onExitSplitView();
              actions.onOpenCreateTerminal(createQuickTerminalDialogDefaults(preferredTerminalShellId, data.terminalQuickLaunchDefaults));
            }}
            onCreateBrowser={() => {
              actions.onExitSplitView();
              actions.onOpenWorkspaceBrowser(projectId, displayMode === "browser" ? "about:blank" : undefined);
            }}
            onCreateNote={() => {
              updateView({ documentKind: "notes" });
              noteCenterProps.onCreateNote(projectId);
              if (routeTool !== "documents") openTool(projectId, "documents");
            }}
            onCreateSpec={() => {
              updateView({ documentKind: "specs" });
              specCenterProps.onCreateSpec(projectId);
              if (routeTool !== "documents") openTool(projectId, "documents");
            }}
            onCreateTask={() => {
              taskCenterProps.onCreateTask(projectId);
              if (routeTool !== "tasks") openTool(projectId, "tasks");
            }}
            isCreatingNote={noteCenterProps.isCreatingNote}
            isCreatingSpec={specCenterProps.isCreatingSpec}
            isCreatingTask={isCreatingTask}
            terminalLaunchMenuItems={terminalLaunchMenuItems}
          />
        )}
        endActions={endActions}
      />
      <TerminalRenameDialog
        terminal={renamingTerminal}
        onClose={() => setRenamingTerminalId(null)}
        onRename={sidebarActions.onRenameTerminal}
      />
    </>
  );
}
