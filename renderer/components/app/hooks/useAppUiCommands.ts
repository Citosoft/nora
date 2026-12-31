import { useRemoteRuntimesStore } from "./useRemoteRuntimes";
import { selectedRemoteHost, openRemoteDraft } from "@/components/app/logic/remote-runtimes/hosts";
import type { CreateTerminalDialogDefaults,UiState } from "@/components/app/types";
import type { ThreadLaunchInput } from "@/components/app/types/thread-workspace/runtime.types";
import type { Dispatch,SetStateAction } from "react";
import { useCallback } from "react";
import { useCanonicalAppSnapshot } from "./useAppDomainState";
import { useNativeRuntimePorts } from "./useNativeRuntimePorts";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";

export type AppUiCommands = {
  openAboutDialog: () => void;
  setAboutDialogOpen: (open: boolean) => void;
  openKeyboardShortcutsDialog: () => void;
  setKeyboardShortcutsDialogOpen: (open: boolean) => void;
  openResourceMonitorDialog: () => void;
  setResourceMonitorDialogOpen: (open: boolean) => void;
  openAddWorkspaceDialog: () => void;
  setAddWorkspaceDialogOpen: (open: boolean) => void;
  openComputerWorkspaceDialog: () => void;
  setComputerWorkspaceDialogOpen: (open: boolean) => void;
  openResetWorkspacesDialog: () => void;
  openNewThread: (defaults?: ThreadLaunchInput | null) => void;
  openCreateTerminalDialog: (defaults: CreateTerminalDialogDefaults) => void;
  openWorkspaceTerminalPresetsDialog: (projectId: string) => void;
  openWorkspaceSwitcherDialog: () => void;
  setWorkspaceSwitcherDialogOpen: (open: boolean) => void;
  setCreateTerminalDialogOpen: (open: boolean) => void;
  closeCreateTerminalDialog: () => void;
  setResetWorkspacesDialogOpen: (open: boolean) => void;
  setWorkspaceTerminalPresetsDialogOpen: (open: boolean) => void;
  clearSessionTabFocus: () => void;
  clearBrowserAndForgeFocus: () => void;
  setInstallCommandDraft: (toolId: string, value: string) => void;
};

export function useAppUiCommands(setUiState: Dispatch<SetStateAction<UiState>>): AppUiCommands {
  const native = useNativeRuntimePorts();
  const remoteRuntimes = useRemoteRuntimesStore();
  const projectId = useCanonicalAppSnapshot()?.project?.id;
  const openAboutDialog = useCallback(() => {
    setUiState((current) => ({ ...current, showAboutDialog: true }));
  }, [setUiState]);

  const setAboutDialogOpen = useCallback((open: boolean) => {
    setUiState((current) => ({ ...current, showAboutDialog: open }));
  }, [setUiState]);

  const openKeyboardShortcutsDialog = useCallback(() => {
    setUiState((current) => ({ ...current, showKeyboardShortcutsDialog: true }));
  }, [setUiState]);

  const setKeyboardShortcutsDialogOpen = useCallback((open: boolean) => {
    setUiState((current) => ({ ...current, showKeyboardShortcutsDialog: open }));
  }, [setUiState]);

  const openResourceMonitorDialog = useCallback(() => {
    setUiState((current) => ({ ...current, showResourceMonitorDialog: true }));
  }, [setUiState]);

  const setResourceMonitorDialogOpen = useCallback((open: boolean) => {
    setUiState((current) => ({ ...current, showResourceMonitorDialog: open }));
  }, [setUiState]);

  const openAddWorkspaceDialog = useCallback(() => {
    setUiState((current) => ({ ...current, showAddWorkspaceModal: true, showComputerWorkspaceModal: false }));
  }, [setUiState]);

  const setAddWorkspaceDialogOpen = useCallback((open: boolean) => {
    setUiState((current) => ({ ...current, showAddWorkspaceModal: open }));
  }, [setUiState]);

  const openComputerWorkspaceDialog = useCallback(() => {
    setUiState((current) => ({
      ...current,
      showAddWorkspaceModal: false,
      showComputerWorkspaceModal: true
    }));
  }, [setUiState]);

  const setComputerWorkspaceDialogOpen = useCallback((open: boolean) => {
    setUiState((current) => ({ ...current, showComputerWorkspaceModal: open }));
  }, [setUiState]);

  const openResetWorkspacesDialog = useCallback(() => {
    setUiState((current) => ({ ...current, showResetWorkspacesDialog: true }));
  }, [setUiState]);

  const openNewThread = useCallback((defaults?: ThreadLaunchInput | null) => {
    // Without a target, a new thread belongs to the chosen workspace, which may be on another computer.
    const remote = defaults ? null : selectedRemoteHost(remoteRuntimes.snapshot());
    if (remote?.content) { remoteRuntimes.uncover(); openRemoteDraft(remote.content.threads); return; }
    void native.launch({ projectId, ...defaults }).catch((cause: unknown) => {
      setUiState((current) => ({ ...current, activeErrorMessage: readIpcErrorMessage(cause, "Thread could not be opened.") }));
    });
  }, [native.launch, projectId, remoteRuntimes, setUiState]);

  const openCreateTerminalDialog = useCallback((defaults: CreateTerminalDialogDefaults) => {
    setUiState((current) => ({
      ...current,
      showCreateTerminalModal: true,
      createTerminalDefaults: defaults
    }));
  }, [setUiState]);

  const openWorkspaceTerminalPresetsDialog = useCallback((projectId: string) => {
    setUiState((current) => ({
      ...current,
      workspaceTerminalPresetsProjectId: projectId
    }));
  }, [setUiState]);

  const openWorkspaceSwitcherDialog = useCallback(() => {
    setUiState((current) => ({ ...current, showWorkspaceSwitcherDialog: true }));
  }, [setUiState]);

  const setWorkspaceSwitcherDialogOpen = useCallback((open: boolean) => {
    setUiState((current) => ({ ...current, showWorkspaceSwitcherDialog: open }));
  }, [setUiState]);

  const setCreateTerminalDialogOpen = useCallback((open: boolean) => {
    setUiState((current) => ({
      ...current,
      showCreateTerminalModal: open,
      createTerminalDefaults: open ? current.createTerminalDefaults : null
    }));
  }, [setUiState]);

  const closeCreateTerminalDialog = useCallback(() => {
    setUiState((current) => ({
      ...current,
      showCreateTerminalModal: false,
      createTerminalDefaults: null
    }));
  }, [setUiState]);

  const setResetWorkspacesDialogOpen = useCallback((open: boolean) => {
    setUiState((current) => ({ ...current, showResetWorkspacesDialog: open }));
  }, [setUiState]);

  const setWorkspaceTerminalPresetsDialogOpen = useCallback((open: boolean) => {
    setUiState((current) => ({
      ...current,
      workspaceTerminalPresetsProjectId: open ? current.workspaceTerminalPresetsProjectId : null
    }));
  }, [setUiState]);

  const clearSessionTabFocus = useCallback(() => {
    setUiState((current) => ({
      ...current,
      focusedBrowserTabId: null,
      focusedForgeViewerTabId: null
    }));
  }, [setUiState]);

  const clearBrowserAndForgeFocus = useCallback(() => {
    setUiState((current) => ({
      ...current,
      focusedBrowserTabId: null,
      focusedForgeViewerTabId: null
    }));
  }, [setUiState]);

  const setInstallCommandDraft = useCallback((toolId: string, value: string) => {
    setUiState((current) => ({
      ...current,
      installCommandDrafts: {
        ...current.installCommandDrafts,
        [toolId]: value
      }
    }));
  }, [setUiState]);

  return {
    openAboutDialog,
    setAboutDialogOpen,
    openKeyboardShortcutsDialog,
    setKeyboardShortcutsDialogOpen,
    openResourceMonitorDialog,
    setResourceMonitorDialogOpen,
    openAddWorkspaceDialog,
    setAddWorkspaceDialogOpen,
    openComputerWorkspaceDialog,
    setComputerWorkspaceDialogOpen,
    openResetWorkspacesDialog,
    openNewThread,
    openCreateTerminalDialog,
    openWorkspaceTerminalPresetsDialog,
    openWorkspaceSwitcherDialog,
    setWorkspaceSwitcherDialogOpen,
    setCreateTerminalDialogOpen,
    closeCreateTerminalDialog,
    setResetWorkspacesDialogOpen,
    setWorkspaceTerminalPresetsDialogOpen,
    clearSessionTabFocus,
    clearBrowserAndForgeFocus,
    setInstallCommandDraft
  };
}
