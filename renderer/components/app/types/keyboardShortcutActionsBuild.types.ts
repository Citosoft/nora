import type { AppUiCommands } from "@/components/app/hooks/useAppUiCommands";
import type { AppView } from "@/components/app/types";
import type { AppSettings, AppState, CreateTerminalPayload } from "@shared/appTypes";
import type { Dispatch, SetStateAction } from "react";

export type KeyboardShortcutActionsBuildDeps = {
  appSettingsTerminalQuickLaunchDefaults: AppSettings["terminalQuickLaunchDefaults"];
  createTerminalWithStatus: (payload: CreateTerminalPayload) => Promise<AppState | null>;
  defaultTerminalShellId: string | null;
  focusLocalTerminalDock: () => void | Promise<void>;
  handleOpenWorkspaceBrowser: (projectId: string, url?: string) => void;
  openSettingsPage: () => void;
  openStartupDependenciesDialog: () => void;
  safely: (action: () => Promise<AppState>) => Promise<AppState | null>;
  setActiveView: Dispatch<SetStateAction<AppView>>;
  setIsChangesSidebarCollapsed: Dispatch<SetStateAction<boolean>>;
  setIsLocalTerminalDockCollapsed: Dispatch<SetStateAction<boolean>>;
  setIsWorkspaceSidebarCollapsed: Dispatch<SetStateAction<boolean>>;
  setWorkspaceQuickSearchRequestId: Dispatch<SetStateAction<number>>;
  snapshot: AppState | null;
  uiCommands: Pick<
    AppUiCommands,
    | "openAddWorkspaceDialog"
    | "openNewThread"
    | "openCreateTerminalDialog"
    | "openKeyboardShortcutsDialog"
    | "openWorkspaceSwitcherDialog"
  >;
};
