import { detectRendererPlatform } from "@/components/app/logic/windowPlatform";
import type { UiState, WindowUiState } from "@/components/app/types";

export const appRootInitialUiState: UiState = {
  workspaceToolRequest: null,
  snapshot: null,
  activeErrorMessage: null,
  showAddWorkspaceModal: false,
  showComputerWorkspaceModal: false,
  showCreateTerminalModal: false,
  createTerminalDefaults: null,
  showAboutDialog: false,
  showKeyboardShortcutsDialog: false,
  showResourceMonitorDialog: false,
  showWorkspaceSwitcherDialog: false,
  removeMissingWorkspaceRoot: null,
  showResetWorkspacesDialog: false,
  workspaceTerminalPresetsProjectId: null,
  browserTabs: [],
  focusedBrowserTabId: null,
  forgeViewerTabs: [],
  focusedForgeViewerTabId: null,
  installCommandDrafts: {}
};

export const appRootInitialWindowUiState: WindowUiState = {
  isMaximized: false,
  isFullScreen: false,
  platform: detectRendererPlatform(),
  cornerMode: "none"
};
