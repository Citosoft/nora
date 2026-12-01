import { WorkspaceSessionProvider } from "@/components/app/context/workspaceSessionContext";
import {
  useWorkspaceSessionPanelActions,
  useWorkspaceSessionPanelData
} from "@/components/app/context/workspaceSessionPanelContext";
import { useCanonicalAppSnapshot } from "@/components/app/hooks/useAppDomainState";
import { useNativeRuntimePorts } from "@/components/app/hooks/useNativeRuntimePorts";
import { useThreadWorkspaceSnapshot } from "@/components/app/hooks/useThreadWorkspaceSnapshot";
import { useWorkspaceNavigation } from "@/components/app/hooks/useWorkspaceNavigation";
import { backFromForgeViewer } from "@/components/app/logic/forgeViewerNavigation";
import { isWorkspaceSpecMarkdownPath, isWorkspaceTaskMarkdownPath } from "@/components/app/logic/workspaceNoraPaths";
import {
  buildWorkspaceSessionCenterSlots,
  resolveActiveWorkspaceSessionCenterSlotId
} from "@/components/app/logic/workspaceSessionCenterSlots";
import {
  getBrowserTabsSignature,
  getProjectScriptsSignature,
  getTerminalShellsSignature,
  getToolsSignature,
  getWorkspaceContextSignature
} from "@/components/app/logic/workspaceSessionSignatures";
import { SessionTabPane, SessionTabStack } from "@/components/app/panels/SessionTabStack";
import { WorkspaceSessionCenterSlotContent } from "@/components/app/panels/WorkspaceSessionCenterSlotContent";
import { WorkspaceSessionToolbar } from "@/components/app/panels/WorkspaceSessionToolbar";
import { WorkspaceSplitViewPanel } from "@/components/app/panels/WorkspaceSplitViewPanel";
import type { CreateTerminalDialogDefaults } from "@/components/app/types";
import type { FileEditorAgentSendTarget } from "@/components/app/types/fileEditor.types";
import type { CheckoutWorkspaceBranchPayload } from "@shared/appTypes";
import type { ReactNode } from "react";
import { useCallback, useEffect, useMemo, useRef } from "react";

export function WorkspaceSessionPanel() {
  const native = useNativeRuntimePorts();
  const { openTool } = useWorkspaceNavigation();
  const threadState = useThreadWorkspaceSnapshot(native.store);
  const {
    project,
    workspace,
    browserTab,
    browserTabs,
    forgeOverview,
    forgeDetail,
    forgeDetailLoading,
    forgeDetailErrorMessage,
    forgeActionLoading,
    forgeCommentLoading,
    forgeViewerTab,
    forgeViewerTabs,
    fileEditorState,
    isDiffExpanded,
    isFullDiffExpanded,
    selectedDiffChange,
    tools,
    projectScripts,
    terminalShells,
    platform,
    resolvedTheme,
    terminalThemeId,
    terminalFontId,
    activeView,
    activeWorkspaceContentTab
  } = useWorkspaceSessionPanelData();
  const {
    onChooseProject,
    onRefreshCatalog,
    onCreateInWorkspace,
    onOpenCreateTerminal,
    onOpenWorkspaceTerminalPresets,
    onOpenWorkspaceBrowser,
    onOpenWorkspaceSwitcher,
    onOpenTaskBoard,
    onOpenSpecBrowser,
    onOpenNoteBrowser,
    onGenerateTasksFromSpec,
    onFocusBrowserTab,
    onOpenFileEditor,
    onCloseForgeViewerTab,
    onOpenForgeUrl,
    onRefreshForgeItem,
    onForgeAction,
    onForgeCommentSubmit,
    onStartIssueThread,
    onSpawnReviewAgent,
    onCloseFileEditorTab,
    onSetActiveWorkspaceContentTab,
    onCloseExpandedDiff,
    onRestart,
    onRestartTerminal,
    onClearTerminal,
    onCheckoutSessionBranch,
    onDestroyTerminal,
    onExitSplitView,
    onFocusAgent,
    onFocusTerminal
  } = useWorkspaceSessionPanelActions();
  const stableWorkspace = useMemo(() => workspace, [getWorkspaceContextSignature(workspace)]);
  const stableTerminalShells = useMemo(() => terminalShells, [getTerminalShellsSignature(terminalShells)]);
  const stableProjectScripts = useMemo(() => projectScripts, [getProjectScriptsSignature(projectScripts)]);
  const stableTools = useMemo(() => tools, [getToolsSignature(tools)]);
  const stableBrowserTabs = useMemo(() => browserTabs, [getBrowserTabsSignature(browserTabs)]);

  const chooseProjectRef = useRef(onChooseProject);
  const refreshCatalogRef = useRef(onRefreshCatalog);
  const createInWorkspaceRef = useRef(onCreateInWorkspace);
  const openCreateTerminalRef = useRef(onOpenCreateTerminal);
  const openWorkspaceTerminalPresetsRef = useRef(onOpenWorkspaceTerminalPresets);
  const openWorkspaceBrowserRef = useRef(onOpenWorkspaceBrowser);
  const openWorkspaceSwitcherRef = useRef(onOpenWorkspaceSwitcher);
  const openTaskBoardRef = useRef(onOpenTaskBoard);
  const openSpecBrowserRef = useRef(onOpenSpecBrowser);
  const openNoteBrowserRef = useRef(onOpenNoteBrowser);
  const focusAgentRef = useRef(onFocusAgent);
  const focusTerminalRef = useRef(onFocusTerminal);
  const focusBrowserTabRef = useRef(onFocusBrowserTab);
  const restartRef = useRef(onRestart);
  const restartTerminalRef = useRef(onRestartTerminal);
  const clearTerminalRef = useRef(onClearTerminal);
  const checkoutSessionBranchRef = useRef(onCheckoutSessionBranch);
  const destroyTerminalRef = useRef(onDestroyTerminal);

  useEffect(() => {
    chooseProjectRef.current = onChooseProject;
    refreshCatalogRef.current = onRefreshCatalog;
    createInWorkspaceRef.current = onCreateInWorkspace;
    openCreateTerminalRef.current = onOpenCreateTerminal;
    openWorkspaceTerminalPresetsRef.current = onOpenWorkspaceTerminalPresets;
    openWorkspaceBrowserRef.current = onOpenWorkspaceBrowser;
    openWorkspaceSwitcherRef.current = onOpenWorkspaceSwitcher;
    openTaskBoardRef.current = onOpenTaskBoard;
    openSpecBrowserRef.current = onOpenSpecBrowser;
    openNoteBrowserRef.current = onOpenNoteBrowser;
    focusAgentRef.current = onFocusAgent;
    focusTerminalRef.current = onFocusTerminal;
    focusBrowserTabRef.current = onFocusBrowserTab;
    restartRef.current = onRestart;
    restartTerminalRef.current = onRestartTerminal;
    clearTerminalRef.current = onClearTerminal;
    checkoutSessionBranchRef.current = onCheckoutSessionBranch;
    destroyTerminalRef.current = onDestroyTerminal;
  }, [
    onChooseProject,
    onRefreshCatalog,
    onCreateInWorkspace,
    onOpenCreateTerminal,
    onOpenWorkspaceTerminalPresets,
    onOpenWorkspaceBrowser,
    onOpenWorkspaceSwitcher,
    onOpenTaskBoard,
    onOpenSpecBrowser,
    onOpenNoteBrowser,
    onFocusAgent,
    onFocusTerminal,
    onFocusBrowserTab,
    onRestart,
    onRestartTerminal,
    onClearTerminal,
    onCheckoutSessionBranch,
    onDestroyTerminal
  ]);

  const chooseProject = useCallback(() => chooseProjectRef.current(), []);
  const refreshCatalog = useCallback(() => refreshCatalogRef.current(), []);
  const createInWorkspace = useCallback((defaults: import("@/components/app/types/thread-workspace/runtime.types").ThreadLaunchInput) => createInWorkspaceRef.current(defaults), []);
  const openCreateTerminal = useCallback((defaults: CreateTerminalDialogDefaults) => openCreateTerminalRef.current(defaults), []);
  const openWorkspaceTerminalPresets = useCallback((projectId: string) => openWorkspaceTerminalPresetsRef.current(projectId), []);
  const openWorkspaceBrowser = useCallback((projectId: string, url?: string) => openWorkspaceBrowserRef.current(projectId, url), []);
  const openFileEditor = useCallback((pathName: string, options?: { selectChange?: boolean; rootPath?: string | null }) => onOpenFileEditor(pathName, options), [onOpenFileEditor]);
  const openWorkspaceSwitcher = useCallback(() => openWorkspaceSwitcherRef.current(), []);
  const openTaskBoard = useCallback(() => openTaskBoardRef.current(), []);
  const openSpecBrowser = useCallback(() => openSpecBrowserRef.current(), []);
  const openNoteBrowser = useCallback(() => openNoteBrowserRef.current(), []);
  const focusAgent = useCallback((agentId: string) => focusAgentRef.current(agentId), []);
  const focusTerminal = useCallback((terminalId: string) => focusTerminalRef.current(terminalId), []);
  const focusBrowserTab = useCallback((tabId: string) => focusBrowserTabRef.current(tabId), []);
  const restart = useCallback((agentId: string) => restartRef.current(agentId), []);
  const restartTerminal = useCallback((sessionId: string) => restartTerminalRef.current(sessionId), []);
  const clearTerminal = useCallback((sessionId: string) => clearTerminalRef.current(sessionId), []);
  const checkoutSessionBranch = useCallback(
    (payload: CheckoutWorkspaceBranchPayload) => checkoutSessionBranchRef.current(payload),
    []
  );
  const destroyTerminal = useCallback((sessionId: string) => destroyTerminalRef.current(sessionId), []);

  const sessionFileEditorTabs = useMemo(
    () => (fileEditorState?.tabs ?? []).filter((tab) => !isWorkspaceTaskMarkdownPath(tab.path)),
    [fileEditorState?.tabs]
  );
  const activeFileEditorTab =
    sessionFileEditorTabs.find((tab) => tab.path === fileEditorState?.activePath) ?? sessionFileEditorTabs[0] ?? null;
  const sessionActiveWorkspaceContentTab =
    activeWorkspaceContentTab === "file" && !activeFileEditorTab ? null : activeWorkspaceContentTab;
  const snapshot = useCanonicalAppSnapshot();
  const activeSpecEditorTab =
    activeFileEditorTab && isWorkspaceSpecMarkdownPath(activeFileEditorTab.path) ? activeFileEditorTab : null;
  const nativeWorkspaceId = threadState.boot.workspaces.find((entry) => entry.shellProjectId === workspace?.project.id)?.id;
  const fileEditorAgentSendTargets = useMemo<FileEditorAgentSendTarget[]>(() => threadState.summaries
    .filter((entry) => !entry.conversation.archivedAt && entry.conversation.workspace.projectId === nativeWorkspaceId)
    .map((entry) => ({ id: entry.conversation.id, label: entry.conversation.title })), [threadState.summaries, nativeWorkspaceId]);

  const handleExitFileEditorForAgentHandoff = useCallback(() => {
    onSetActiveWorkspaceContentTab(null);
    onExitSplitView();
  }, [onSetActiveWorkspaceContentTab, onExitSplitView]);

  const handleCloseActiveFileEditorTab = useCallback(() => {
    if (activeFileEditorTab) {
      onCloseFileEditorTab(activeFileEditorTab.path);
    }
  }, [activeFileEditorTab, onCloseFileEditorTab]);

  const forgeDetailPanelProps = useMemo(
    () => ({
      detail: forgeDetail,
      detailLoading: forgeDetailLoading,
      detailErrorMessage: forgeDetailErrorMessage,
      actionLoading: forgeActionLoading,
      commentLoading: forgeCommentLoading,
      onOpenUrl: onOpenForgeUrl,
      onOpenInViewer: null as (() => void) | null,
      onBackToList: () => backFromForgeViewer({ tab: forgeViewerTab, openTool, closeViewer: onCloseForgeViewerTab }),
      onRefreshDetail: onRefreshForgeItem,
      onAction: onForgeAction,
      onCommentSubmit: onForgeCommentSubmit,
      onStartIssueThread: onStartIssueThread,
      onSpawnReviewAgent: onSpawnReviewAgent
    }),
    [
      forgeActionLoading,
      forgeCommentLoading,
      forgeDetail,
      forgeDetailErrorMessage,
      forgeDetailLoading,
      forgeViewerTab,
      openTool,
      onCloseForgeViewerTab,
      onForgeAction,
      onForgeCommentSubmit,
      onOpenForgeUrl,
      onRefreshForgeItem,
      onStartIssueThread,
      onSpawnReviewAgent
    ]
  );

  const sessionForgeViewerTabs = useMemo(
    () => forgeViewerTabs.filter((tab) => tab.kind === "workflow_run"),
    [forgeViewerTabs]
  );
  const sessionForgeViewerTab = forgeViewerTab?.kind === "workflow_run" ? forgeViewerTab : null;

  const workspaceSessionCenterSlots = useMemo(
    () =>
      buildWorkspaceSessionCenterSlots({
        activeWorkspaceContentTab: sessionActiveWorkspaceContentTab,
        isDiffExpanded,
        isFullDiffExpanded,
        selectedDiffChange,
        fileEditorTabCount: sessionFileEditorTabs.length,
        forgeViewerTabCount: sessionForgeViewerTabs.length
      }),
    [
      sessionActiveWorkspaceContentTab,
      sessionFileEditorTabs.length,
      sessionForgeViewerTabs.length,
      isDiffExpanded,
      isFullDiffExpanded,
      selectedDiffChange
    ]
  );

  const activeCenterSlotId = useMemo(
    () =>
      resolveActiveWorkspaceSessionCenterSlotId({
        activeWorkspaceContentTab: sessionActiveWorkspaceContentTab,
        isDiffExpanded,
        isFullDiffExpanded,
        selectedDiffChange,
        activeFileEditorTab,
        forgeViewerTab: sessionForgeViewerTab
      }),
    [
      activeFileEditorTab,
      sessionActiveWorkspaceContentTab,
      browserTab,
      sessionForgeViewerTab,
      isDiffExpanded,
      isFullDiffExpanded,
      selectedDiffChange
    ]
  );

  const contextValue = {
    project,
    workspace: stableWorkspace,
    tools: stableTools,
    projectScripts: stableProjectScripts,
    terminalShells: stableTerminalShells,
    platform,
    resolvedTheme,
    terminalThemeId,
    terminalFontId,
    onChooseProject: chooseProject,
    onRefreshCatalog: refreshCatalog,
    onCreateInWorkspace: createInWorkspace,
    onOpenCreateTerminal: openCreateTerminal,
    onOpenWorkspaceTerminalPresets: openWorkspaceTerminalPresets,
    onOpenWorkspaceBrowser: openWorkspaceBrowser,
    onOpenWorkspaceSwitcher: openWorkspaceSwitcher,
    onOpenTaskBoard: openTaskBoard,
    onOpenSpecBrowser: openSpecBrowser,
    onOpenNoteBrowser: openNoteBrowser,
    onFocusAgent: focusAgent,
    onFocusTerminal: focusTerminal,
    onFocusBrowserTab: focusBrowserTab,
    onRestart: restart,
    onRestartTerminal: restartTerminal,
    onClearTerminal: clearTerminal,
    onCheckoutSessionBranch: checkoutSessionBranch,
    onDestroyTerminal: destroyTerminal,
    browserTabs: stableBrowserTabs
  };

  const workspaceCenterBody: ReactNode = activeView ? (
    <SessionTabStack>
      <SessionTabPane visible>
        <WorkspaceSplitViewPanel view={activeView} />
      </SessionTabPane>
    </SessionTabStack>
  ) : (
    <SessionTabStack>
      {workspaceSessionCenterSlots.map((slot) => (
        <SessionTabPane key={slot.id} visible={activeCenterSlotId === slot.id}>
          <WorkspaceSessionCenterSlotContent
            slot={slot}
            resolvedTheme={resolvedTheme}
            snapshotChanges={snapshot?.changes ?? []}
            onCloseExpandedDiff={onCloseExpandedDiff}
            sessionFileEditorTabs={sessionFileEditorTabs}
            activeSessionFileEditorTab={activeFileEditorTab}
            activeSpecEditorTab={activeSpecEditorTab}
            onGenerateTasksFromSpec={onGenerateTasksFromSpec}
            fileEditorAgentSendTargets={fileEditorAgentSendTargets}
            onExitFileEditorForAgentHandoff={handleExitFileEditorForAgentHandoff}
            onOpenFileEditor={openFileEditor}
            onCloseActiveFileEditorTab={handleCloseActiveFileEditorTab}
            forgeViewerTab={sessionForgeViewerTab}
            forgeDetailProps={forgeDetailPanelProps}
            stableTools={stableTools}
            forgeOverview={forgeOverview}
          />
        </SessionTabPane>
      ))}
    </SessionTabStack>
  );

  return (
    <WorkspaceSessionProvider value={contextValue}>
      <div className="flex h-full min-h-0 flex-col">
        {activeView ? (
          <div className="border-b border-border/60 bg-background/60 px-3 py-2">
            <WorkspaceSessionToolbar />
          </div>
        ) : null}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">{workspaceCenterBody}</div>
      </div>
    </WorkspaceSessionProvider>
  );
}
