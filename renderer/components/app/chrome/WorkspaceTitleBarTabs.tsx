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
import { useThreadWorkspaceSnapshot } from "@/components/app/hooks/useThreadWorkspaceSnapshot";
import { useWorkspaceNavigation } from "@/components/app/hooks/useWorkspaceNavigation";
import { useWorkspaceView } from "@/components/app/hooks/useWorkspaceView";
import { isAgentBusyAt } from "@/components/app/logic/agentBusy";
import { performWorkspaceSessionTabClose } from "@/components/app/logic/performWorkspaceSessionTabClose";
import { isRunnableTerminalPreset } from "@/components/app/logic/terminalPresets";
import { createQuickTerminalDialogDefaults, createQuickTerminalPayload } from "@/components/app/logic/terminalQuickLaunch";
import { resolvePreferredTerminalShellId } from "@/components/app/logic/terminalShellPreferences";
import { buildThreadSessionTabs } from "@/components/app/logic/thread-workspace/sessionTabs";
import {
  buildBrowserModeTabs,
  buildDocumentModeTabs,
  buildForgeItemModeTabs,
  buildTaskModeTabs,
  buildTerminalModeTabs,
  filterSessionTabsForMode,
  getRemainingNeighborTab,
  isBotChatSessionTab,
  resolveNaturalTabStripMode,
  toggleTabStripOverrideMode
} from "@/components/app/logic/titleBarTabStrip";
import {
  isWorkspaceNoteMarkdownPath,
  isWorkspaceSpecMarkdownPath,
  isWorkspaceTaskMarkdownPath
} from "@/components/app/logic/workspaceNoraPaths";
import { resolveWorkspaceDocumentKindForPath } from "@/components/app/logic/workspace-navigation/documents";
import {
  getActiveWorkspaceSessionTabId,
  getFileWorkspaceSessionTabId,
  getWorkspaceSessionTabId,
  getWorkspaceSessionTabToFocusAfterClose,
  getWorkspaceSessionTabs
} from "@/components/app/logic/workspaceSessionTabs";
import { TerminalLaunchMenuItems } from "@/components/app/panels/workspace-tools/TerminalLaunchMenuItems";
import { TerminalRenameDialog } from "@/components/app/panels/workspace-tools/TerminalRenameDialog";
import { WorkspacePortsMenu } from "@/components/app/panels/workspace-tools/WorkspacePortsMenu";
import { WorkspaceScriptsMenu } from "@/components/app/panels/workspace-tools/WorkspaceScriptsMenu";
import type { TitleBarTabMode, WorkspaceTitleBarTabsProps } from "@/components/app/types/titleBarTabStrip.types";
import type { WorkspaceSessionTab } from "@/components/app/types/workflow.types";
import { ContextMenuItem, ContextMenuSeparator } from "@/components/ui/context-menu";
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
  documents: "Workspace document tabs",
  tasks: "Workspace task tabs",
  issues: "Workspace issue tabs",
  "merge-requests": "Workspace pull request tabs"
};

/**
 * Single coordinator for the window title-bar tab strip across every workspace mode, with a
 * compact mode toggle so users can preview or jump to another mode's tabs without switching modes first.
 */
export function WorkspaceTitleBarTabs({ obscured, shouldShowProjectSelectorScreen }: WorkspaceTitleBarTabsProps) {
  const { noteCenterProps, specCenterProps, taskCenterProps } = useAppMainCenterContent();
  const { forgeItems } = useSessionCenterPorts();
  const data = useWorkspaceSessionPanelData();
  const actions = useWorkspaceSessionPanelActions();
  const sidebarActions = useWorkspaceSidebarActions();
  const { terminalPresets, terminalQuickLaunchDefaults, isCreatingTask } = useWorkspaceSidebarRuntime();
  const snapshot = useCanonicalAppSnapshot();
  const native = useNativeRuntimePorts();
  const threadState = useThreadWorkspaceSnapshot(native.store);
  const { route, openTool, closeTool, preferences, setPreferences } = useWorkspaceNavigation();
  const workspace = data.workspace;
  const projectId = workspace?.project.id ?? null;
  const { view, updateView } = useWorkspaceView(projectId ?? "");

  const [overrideMode, setOverrideMode] = useState<TitleBarTabMode | null>(null);
  const [closingTerminalIds, setClosingTerminalIds] = useState<string[]>([]);
  const [renamingTerminalId, setRenamingTerminalId] = useState<string | null>(null);
  const sessionTabOrderRef = useRef<string[]>([]);

  useEffect(() => {
    sessionTabOrderRef.current = [];
    setClosingTerminalIds([]);
    setRenamingTerminalId(null);
    setOverrideMode(null);
  }, [projectId]);

  useEffect(() => {
    const activeIds = new Set((workspace?.terminals ?? []).map((terminal) => terminal.id));
    setClosingTerminalIds((current) => {
      const next = current.filter((id) => activeIds.has(id));
      return next.length === current.length ? current : next;
    });
  }, [workspace?.terminals]);

  const sessionFileEditorTabs = useMemo(
    () => (data.fileEditorState?.tabs ?? []).filter((tab) => !isWorkspaceTaskMarkdownPath(tab.path)),
    [data.fileEditorState?.tabs]
  );
  const activeFileEditorTab =
    sessionFileEditorTabs.find((tab) => tab.path === data.fileEditorState?.activePath) ??
    sessionFileEditorTabs[0] ??
    null;
  const expandedDiffPath = data.isDiffExpanded
    ? (data.isFullDiffExpanded ? "__all_changes__" : (data.selectedDiffChange ? data.selectedDiffChange.path : null))
    : null;
  const nativeWorkspaceId = threadState.boot.workspaces.find((entry) => entry.shellProjectId === projectId)?.id;
  const openDocuments = useMemo(
    () => threadState.layout.documents.filter((entry) => entry.workspaceId === nativeWorkspaceId && threadState.layout.openIds.includes(entry.id)),
    [nativeWorkspaceId, threadState.layout.documents, threadState.layout.openIds]
  );

  const sessionForgeViewerTabs = useMemo(
    () => data.forgeViewerTabs.filter((tab) => tab.kind === "workflow_run"),
    [data.forgeViewerTabs]
  );
  const sessionForgeViewerTab = data.forgeViewerTab?.kind === "workflow_run" ? data.forgeViewerTab : null;

  const orderedSessionTabs = useMemo(() => {
    const toolTabs = getWorkspaceSessionTabs(
      workspace,
      data.browserTabs,
      sessionForgeViewerTabs,
      data.splitViews,
      sessionFileEditorTabs,
      expandedDiffPath,
      data.isFullDiffExpanded ? (snapshot?.changes.length ?? 0) : undefined
    );
    const combined: WorkspaceSessionTab[] = [
      ...buildThreadSessionTabs(threadState, openDocuments, nativeWorkspaceId ?? null),
      ...toolTabs.filter((entry) => entry.kind !== "agent" && entry.kind !== "browser" && entry.kind !== "terminal")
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
    sessionFileEditorTabs,
    sessionForgeViewerTabs,
    data.isFullDiffExpanded,
    data.splitViews,
    expandedDiffPath,
    nativeWorkspaceId,
    openDocuments,
    snapshot?.changes.length,
    threadState,
    workspace
  ]);

  const threadsTabs = useMemo(() => filterSessionTabsForMode(orderedSessionTabs, "threads"), [orderedSessionTabs]);
  const botsTabs = useMemo(() => filterSessionTabsForMode(orderedSessionTabs, "bots"), [orderedSessionTabs]);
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

  const sessionContentTab = data.activeWorkspaceContentTab === "file" && !activeFileEditorTab
    ? null
    : data.activeWorkspaceContentTab;
  const activeToolTabId = getActiveWorkspaceSessionTabId({
    activeViewId: data.activeView?.id ?? null,
    activeWorkspaceContentTab: sessionContentTab,
    activeFileEditorPath: activeFileEditorTab?.path ?? null,
    expandedDiffPath,
    activeForgeViewerTabId: sessionForgeViewerTab?.id ?? null,
    activeBrowserTabId: null,
    activeAgentId: data.agent?.id ?? null,
    activeTerminalId: null
  });
  const showNativeThread = !!threadState.layout.activeId && !sessionContentTab && !sessionForgeViewerTab && !data.activeView;
  const sessionActiveTabId = showNativeThread ? threadState.layout.activeId : activeToolTabId;
  const activeSessionTab = sessionActiveTabId
    ? orderedSessionTabs.find((tab) => getWorkspaceSessionTabId(tab) === sessionActiveTabId) ?? null
    : null;
  const hasActiveSessionItem = Boolean(
    threadState.layout.activeId || sessionContentTab || sessionForgeViewerTab || data.activeView
  );

  const routeTool = route && route.projectId === projectId ? route.tool : null;
  const naturalMode = resolveNaturalTabStripMode({
    hasActiveWorkspace: Boolean(workspace),
    obscured,
    routeTool,
    sidebarMode: preferences.sidebarMode,
    hasActiveSessionItem,
    activeIsBotChat: activeSessionTab ? isBotChatSessionTab(activeSessionTab) : false
  });

  // Reset manual tab-strip preview whenever the user actually navigates to a new mode or session item.
  const navigationResetKey = `${routeTool ?? ""}|${preferences.sidebarMode}|${obscured ? "1" : "0"}|${sessionActiveTabId ?? ""}`;
  const previousNavigationResetKeyRef = useRef(navigationResetKey);
  useEffect(() => {
    if (previousNavigationResetKeyRef.current !== navigationResetKey) {
      previousNavigationResetKeyRef.current = navigationResetKey;
      setOverrideMode(null);
    }
  }, [navigationResetKey]);

  const displayMode: TitleBarTabMode | null = overrideMode ?? naturalMode;
  const isPreviewingOtherMode = displayMode !== null && displayMode !== naturalMode;

  const selectedTerminal = visibleTerminals.find((terminal) => terminal.id === view.terminalId) ?? visibleTerminals.at(-1) ?? null;
  const focusedBrowserTab = routeTool === "browser" && data.browserTab?.projectId === projectId ? data.browserTab : null;
  const selectedBrowserTab = focusedBrowserTab ?? projectBrowserTabs.find((tab) => tab.id === view.browserTabId) ?? projectBrowserTabs.at(-1) ?? null;
  const currentDocumentTab = projectDocumentTabs.find((tab) => tab.path === data.fileEditorState?.activePath);
  const selectedDocumentTab = projectDocumentTabs.find((tab) => tab.path === view.documentPath) ?? currentDocumentTab ?? projectDocumentTabs.at(-1) ?? null;
  const selectedTaskTab = view.taskPath
    ? projectTaskTabs.find((tab) => tab.path === view.taskPath) ?? null
    : null;
  const activeIssueTab = data.forgeViewerTab?.projectId === projectId && data.forgeViewerTab.kind === "issue"
    ? data.forgeViewerTab : null;
  const activeMergeRequestTab = data.forgeViewerTab?.projectId === projectId && data.forgeViewerTab.kind === "pull_request"
    ? data.forgeViewerTab : null;

  const displayedTabs = useMemo(() => {
    switch (displayMode) {
      case "threads": return threadsTabs;
      case "bots": return botsTabs;
      case "terminals": return terminalTabs;
      case "browser": return browserTabs;
      case "documents": return documentTabs;
      case "tasks": return taskTabs;
      case "issues": return issueTabs;
      case "merge-requests": return mergeRequestTabs;
      case null: return [];
    }
  }, [botsTabs, browserTabs, displayMode, documentTabs, issueTabs, mergeRequestTabs, taskTabs, terminalTabs, threadsTabs]);

  const naturalActiveTabId = useMemo(() => {
    switch (displayMode) {
      case "threads":
      case "bots":
        return sessionActiveTabId;
      case "terminals":
        return selectedTerminal?.id ?? null;
      case "browser":
        return selectedBrowserTab?.id ?? null;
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
  }, [activeIssueTab?.id, activeMergeRequestTab?.id, displayMode, selectedBrowserTab?.id, selectedDocumentTab, selectedTaskTab, selectedTerminal?.id, sessionActiveTabId]);

  const displayedActiveTabId = isPreviewingOtherMode ? null : naturalActiveTabId;

  const selectSessionTab = useCallback((tab: WorkspaceSessionTab): void => {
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
      case "file":
        actions.onExitSplitView();
        actions.onSetActiveWorkspaceContentTab("file");
        actions.onFocusFileEditorTab(tab.path);
        return;
      case "diff":
        actions.onExitSplitView();
        actions.onSetActiveWorkspaceContentTab("diff");
        return;
    }
  }, [actions, closeTool, native.store, preferences.sidebarMode, route, setPreferences]);

  const handleSelectTab = useCallback((tab: WorkspaceSessionTab): void => {
    setOverrideMode(null);
    switch (displayMode) {
      case "threads":
      case "bots":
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
      case null:
        return;
    }
  }, [actions, displayMode, openTool, projectId, routeTool, selectSessionTab, updateView]);

  const closeSessionTab = useCallback((tab: WorkspaceSessionTab): void => {
    const closedStableId = getWorkspaceSessionTabId(tab);
    const closingActive = !isPreviewingOtherMode && closedStableId === sessionActiveTabId;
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
        actions.onSetActiveWorkspaceContentTab(activeFileEditorTab ? "file" : null);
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
  }, [actions, activeFileEditorTab, data.isFullDiffExpanded, displayedTabs, isPreviewingOtherMode, native.store, selectSessionTab, sessionActiveTabId]);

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
    const activeAgent = !isPreviewingOtherMode
      ? agentTargets.find((tab) => getWorkspaceSessionTabId(tab) === sessionActiveTabId) ?? null
      : null;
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
    displayMode,
    displayedTabs,
    documentTabs,
    forgeItems,
    isPreviewingOtherMode,
    issueTabs,
    mergeRequestTabs,
    selectSessionTab,
    selectedBrowserTab?.id,
    selectedDocumentTab,
    selectedTaskTab,
    selectedTerminal?.id,
    sessionActiveTabId,
    sidebarActions,
    taskTabs,
    terminalTabs,
    updateView
  ]);

  const handleCloseTab = useCallback((tab: WorkspaceSessionTab): void => {
    handleCloseMany([tab]);
  }, [handleCloseMany]);

  const hideMobileOverlay = preferences.sidebarMode === "mobile" && !routeTool && !hasActiveSessionItem;
  const mustShowToolStrip =
    naturalMode === "browser" ||
    naturalMode === "terminals" ||
    naturalMode === "documents" ||
    naturalMode === "tasks" ||
    naturalMode === "issues" ||
    naturalMode === "merge-requests";
  const shouldRenderStrip = Boolean(workspace) && !shouldShowProjectSelectorScreen && !hideMobileOverlay && (data.showSessionTabs || mustShowToolStrip);

  useActiveTabStripCommands({
    active: shouldRenderStrip && displayMode !== null,
    tabs: displayedTabs,
    activeTabId: displayedActiveTabId,
    onSelect: handleSelectTab,
    onClose: handleCloseTab
  });

  if (!shouldRenderStrip || !workspace || !projectId) {
    return null;
  }

  const counts: Record<TitleBarTabMode, number> = {
    threads: threadsTabs.length,
    bots: botsTabs.length,
    terminals: terminalTabs.length,
    browser: browserTabs.length,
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
            counts={counts}
            onSelect={(mode) => setOverrideMode((current) => toggleTabStripOverrideMode(naturalMode, current, mode))}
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
