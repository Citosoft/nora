import { WorkspaceSessionProvider } from "@/components/app/context/workspaceSessionContext";
import {
  useWorkspaceSessionPanelActions,
  useWorkspaceSessionPanelData
} from "@/components/app/context/workspaceSessionPanelContext";
import {
  getBrowserTabsSignature,
  getProjectScriptsSignature,
  getTerminalShellsSignature,
  getToolsSignature,
  getWorkspaceContextSignature
} from "@/components/app/logic/workspaceSessionSignatures";
import { SessionTabPane, SessionTabStack } from "@/components/app/panels/SessionTabStack";
import { ThreadWorkspaceCenter } from "@/components/app/panels/threads/ThreadWorkspaceCenter";
import { WorkspaceSessionToolbar } from "@/components/app/panels/WorkspaceSessionToolbar";
import { WorkspaceSplitViewPanel } from "@/components/app/panels/WorkspaceSplitViewPanel";
import type { CreateTerminalDialogDefaults } from "@/components/app/types";
import type { CheckoutWorkspaceBranchPayload } from "@shared/appTypes";
import type { ReactNode } from "react";
import { useCallback, useEffect, useMemo, useRef } from "react";

export function WorkspaceSessionPanel() {
  const {
    project,
    workspace,
    browserTabs,
    tools,
    projectScripts,
    terminalShells,
    platform,
    resolvedTheme,
    terminalThemeId,
    terminalFontId,
    activeView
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
    onFocusBrowserTab,
    onRestart,
    onRestartTerminal,
    onClearTerminal,
    onCheckoutSessionBranch,
    onDestroyTerminal,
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
      <SessionTabPane visible>
        <ThreadWorkspaceCenter />
      </SessionTabPane>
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
