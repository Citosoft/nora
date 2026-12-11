import type { AppToast } from "./appToast.types";

export interface UseBotDirectMessageToastsArgs {
  /** Whether the Settings modal is open and covering the workspace view. */
  settingsOpen: boolean;
  closeSettingsPage: () => void;
  showToast: (toast: Omit<AppToast, "id">) => number;
  dismissToast: (toastId: number) => void;
}
