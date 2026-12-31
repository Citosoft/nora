import type { ComputerWorkspaceDialogProps } from "@/components/app/types/remoteRuntimes.types";
import type { KeyboardShortcutsDialogProps } from "@/components/app/dialogs/KeyboardShortcutsDialog";
import type { OnboardingDialogProps } from "@/components/app/dialogs/OnboardingDialog";
import type { StatusBarContextValue } from "@/components/app/logic/statusBarContext";
import type { AppMainChromeTopBannersProps } from "@/components/app/types/appMainChromeTopBanners.types";
import type {
  AboutDialogProps,
  AddWorkspaceDialogProps,
  ResourceMonitorDialogProps,
  StartupDependenciesDialogProps,
  TitleBarProps
} from "@/components/app/types/chromeDialog.types";
import type { AppState } from "@shared/appTypes";
import type { ReactElement } from "react";

export type AppPreLaunchViewProps = {
  snapshot: AppState | null;
  isOnboardingOpen: boolean;
  statusBar: StatusBarContextValue;
  loadingTitleBarProps: TitleBarProps;
  onboardingTitleBarProps: TitleBarProps | null;
  topBannersProps: AppMainChromeTopBannersProps;
  loadingOnboardingDialogProps: OnboardingDialogProps;
  onboardingOnboardingDialogProps: OnboardingDialogProps | null;
  startupDependenciesDialogProps: StartupDependenciesDialogProps;
  loadingActivity: ReactElement;
  onboardingActivity: ReactElement;
  addWorkspaceDialogProps: AddWorkspaceDialogProps;
  computerWorkspaceDialogProps: ComputerWorkspaceDialogProps;
  keyboardShortcutsDialogProps: KeyboardShortcutsDialogProps;
  resourceMonitorDialogProps: ResourceMonitorDialogProps;
  aboutDialogProps: AboutDialogProps;
};
