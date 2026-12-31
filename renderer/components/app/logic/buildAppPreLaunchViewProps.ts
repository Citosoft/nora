import type { ComputerWorkspaceDialogProps } from "@/components/app/types/remoteRuntimes.types";
import { noraSystemClient } from "@/components/app/clients/noraSystemClient";
import type { KeyboardShortcutsDialogProps } from "@/components/app/dialogs/KeyboardShortcutsDialog";
import type { AppUiCommands } from "@/components/app/hooks/useAppUiCommands";
import type { UiState, WindowUiState } from "@/components/app/types";
import type { AppMainChromeTopBannersProps } from "@/components/app/types/appMainChromeTopBanners.types";
import type { CommonPreLaunchTitleBarInput } from "@/components/app/types/appPreLaunchTitleBar.types";
import type {
  AboutDialogProps,
  AddWorkspaceDialogProps,
  ResourceMonitorDialogProps,
  StartupDependenciesDialogProps,
  TitleBarProps
} from "@/components/app/types/chromeDialog.types";
import type { AppState } from "@shared/appTypes";
import type { StartupDependency, StartupDependencyId, StartupDependencyReport } from "@shared/types/startupDependency.types";
import type { Dispatch, SetStateAction } from "react";

export function buildPreLaunchTitleBarCommonInput(args: {
  windowUiState: WindowUiState;
  useMacTitleBarChrome: boolean;
  themeMode: TitleBarProps["themeMode"];
  resolvedTheme: TitleBarProps["resolvedTheme"];
  onToggleTheme: () => void;
  onOpenSettings: () => void;
  onOpenKeyboardShortcuts: () => void;
  onOpenResourceMonitor: () => void;
  onOpenAbout: () => void;
  onSubmitIssue: () => void;
  installedIdes: TitleBarProps["installedIdes"];
  isLoadingInstalledIdes: boolean;
  defaultIdeId: string | null;
  onAddWorkspace: () => void;
  onAddComputerWorkspace: () => void;
  onOpenStartupDependencies: () => void;
  onOpenOnboarding: () => void;
}): CommonPreLaunchTitleBarInput {
  return {
    windowUiState: args.windowUiState,
    useMacTitleBarChrome: args.useMacTitleBarChrome,
    themeMode: args.themeMode,
    resolvedTheme: args.resolvedTheme,
    onToggleTheme: args.onToggleTheme,
    onOpenSettings: args.onOpenSettings,
    onOpenKeyboardShortcuts: args.onOpenKeyboardShortcuts,
    onOpenResourceMonitor: args.onOpenResourceMonitor,
    onOpenAbout: args.onOpenAbout,
    onSubmitIssue: args.onSubmitIssue,
    installedIdes: args.installedIdes,
    isLoadingInstalledIdes: args.isLoadingInstalledIdes,
    defaultIdeId: args.defaultIdeId,
    onAddWorkspace: args.onAddWorkspace,
    onAddComputerWorkspace: args.onAddComputerWorkspace,
    onOpenStartupDependencies: args.onOpenStartupDependencies,
    onOpenOnboarding: args.onOpenOnboarding
  };
}

export function buildPreLaunchTopBannersProps(args: {
  linuxUpdateStatus: AppMainChromeTopBannersProps["linuxUpdateStatus"];
  onCopyLinuxUpdateCommand: () => void;
  onOpenLinuxRelease: () => void;
  onDismissLinuxUpdate: () => void;
}): AppMainChromeTopBannersProps {
  return {
    linuxUpdateStatus: args.linuxUpdateStatus,
    onCopyLinuxUpdateCommand: args.onCopyLinuxUpdateCommand,
    onOpenLinuxRelease: args.onOpenLinuxRelease,
    onDismissLinuxUpdate: args.onDismissLinuxUpdate
  };
}

export function buildPreLaunchStartupDependenciesDialogProps(args: {
  shouldShowStartupDependenciesDialog: boolean;
  effectiveStartupDependencyReport: StartupDependencyReport | null;
  isStartupDependencyDialogBusy: boolean;
  startupDependencyInstallTargetId: StartupDependencyId | null;
  startupDependencyInstallErrorMessage: string | null;
  simulatedMissingDependencyIds: StartupDependencyId[];
  handleStartupDependenciesDialogOpenChange: (open: boolean) => void;
  installStartupDependencyWithRefresh: (dependencyId: StartupDependencyId) => Promise<void>;
  copyStartupDependencyInstructions: (dependency: StartupDependency) => Promise<void>;
  toggleSimulatedMissingDependency: (dependencyId: StartupDependencyId) => void;
  clearSimulatedMissingDependencies: () => void;
  reloadStartupDependencyReport: () => Promise<void>;
}): StartupDependenciesDialogProps {
  return {
    open: args.shouldShowStartupDependenciesDialog,
    dependencies: args.effectiveStartupDependencyReport?.dependencies ?? [],
    isLoading: args.isStartupDependencyDialogBusy,
    installTargetId: args.startupDependencyInstallTargetId,
    installErrorMessage: args.startupDependencyInstallErrorMessage,
    simulatedMissingDependencyIds: args.simulatedMissingDependencyIds,
    onOpenChange: args.handleStartupDependenciesDialogOpenChange,
    onInstallDependency: (dependencyId) => {
      void args.installStartupDependencyWithRefresh(dependencyId);
    },
    onCopyInstructions: args.copyStartupDependencyInstructions,
    onToggleSimulatedMissing: args.toggleSimulatedMissingDependency,
    onClearSimulation: args.clearSimulatedMissingDependencies,
    onReload: () => {
      void args.reloadStartupDependencyReport();
    },
    onQuit: () => {
      void noraSystemClient.closeWindow();
    }
  };
}

export function buildPreLaunchAddWorkspaceDialogProps(args: {
  uiState: UiState;
  setUiState: Dispatch<SetStateAction<UiState>>;
  normalizeSnapshot: (next: AppState) => AppState;
  uiCommands: AppUiCommands;
  onChooseLocalWorkspace: () => void;
}): AddWorkspaceDialogProps {
  return {
    open: args.uiState.showAddWorkspaceModal,
    tools: [],
    preferredAgentToolId: null,
    onOpenChange: args.uiCommands.setAddWorkspaceDialogOpen,
    onChooseLocal: args.onChooseLocalWorkspace,
    onChooseComputer: args.uiCommands.openComputerWorkspaceDialog,
    onWorkspaceCloned: (nextState) => {
      const next = args.normalizeSnapshot(nextState);
      args.setUiState((current) => ({
        ...current,
        showAddWorkspaceModal: false,
        activeErrorMessage: next.errorMessage || current.activeErrorMessage,
        snapshot: next
      }));
    }
  };
}

export function buildPreLaunchComputerWorkspaceDialogProps(args: {
  uiState: UiState;
  uiCommands: AppUiCommands;
}): ComputerWorkspaceDialogProps {
  return {
    open: args.uiState.showComputerWorkspaceModal,
    onOpenChange: args.uiCommands.setComputerWorkspaceDialogOpen,
    onBack: args.uiCommands.openAddWorkspaceDialog
  };
}

export function buildPreLaunchKeyboardShortcutsDialogProps(args: {
  uiState: UiState;
  uiCommands: AppUiCommands;
}): KeyboardShortcutsDialogProps {
  return {
    open: args.uiState.showKeyboardShortcutsDialog,
    onOpenChange: args.uiCommands.setKeyboardShortcutsDialogOpen
  };
}

export function buildPreLaunchResourceMonitorDialogProps(args: {
  uiState: UiState;
  uiCommands: AppUiCommands;
}): ResourceMonitorDialogProps {
  return {
    open: args.uiState.showResourceMonitorDialog,
    onOpenChange: args.uiCommands.setResourceMonitorDialogOpen
  };
}

export function buildPreLaunchAboutDialogProps(args: {
  uiState: UiState;
  uiCommands: AppUiCommands;
  focusLocalTerminalDock: () => Promise<void>;
}): AboutDialogProps {
  return {
    open: args.uiState.showAboutDialog,
    onOpenChange: args.uiCommands.setAboutDialogOpen,
    focusLocalTerminalDock: args.focusLocalTerminalDock
  };
}
