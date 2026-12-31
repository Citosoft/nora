import type { ComputerWorkspaceDialogProps } from "@/components/app/types/remoteRuntimes.types";
import type {
AboutDialogProps,
AddWorkspaceDialogProps,
AnalyticsConsentDialogProps,
BrowserCookieImportPromptDialogProps,
CreatePullRequestDialogProps,
CreateTerminalDialogProps,
ErrorDialogProps,
LinuxAptSetupDialogProps,
OAuthDeviceCodeDialogProps,
RemoveMissingWorkspaceDialogProps,
ResetWorkspacesDialogProps,
ResourceMonitorDialogProps,
StartupDependenciesDialogProps,
WorkspaceSwitcherDialogProps,
WorkspaceTerminalPresetsDialogProps
} from "@/components/app/types/chromeDialog.types";

export type AppModalDialogsKeyboardShortcutsSlice = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export type AppModalDialogsContextValue = {
  error: ErrorDialogProps;
  oauthDevice: OAuthDeviceCodeDialogProps;
  startupDependencies: StartupDependenciesDialogProps;
  removeMissingWorkspace: RemoveMissingWorkspaceDialogProps;
  resetWorkspaces: ResetWorkspacesDialogProps;
  workspaceTerminalPresets: WorkspaceTerminalPresetsDialogProps;
  createTerminal: CreateTerminalDialogProps;
  createPullRequest: CreatePullRequestDialogProps;
  addWorkspace: AddWorkspaceDialogProps;
  computerWorkspace: ComputerWorkspaceDialogProps;
  linuxAptSetup: LinuxAptSetupDialogProps;
  browserCookieImport: BrowserCookieImportPromptDialogProps;
  analyticsConsent: AnalyticsConsentDialogProps;
  about: AboutDialogProps;
  keyboardShortcuts: AppModalDialogsKeyboardShortcutsSlice;
  resourceMonitor: ResourceMonitorDialogProps;
  workspaceSwitcher: WorkspaceSwitcherDialogProps;
};
