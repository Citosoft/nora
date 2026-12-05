import type { ComputerUseBridge } from "@shared/ipc/types/computerUseGateway.types";

export const computerUseClient: ComputerUseBridge = {
  getStatus: () => window.nora.computerUse.getStatus(),
  installDriver: () => window.nora.computerUse.installDriver(),
  answerPrompt: (answer) => window.nora.computerUse.answerPrompt(answer),
  revokeWindow: (windowId) => window.nora.computerUse.revokeWindow(windowId),
  revokeAllWindows: () => window.nora.computerUse.revokeAllWindows(),
  openPermissionSettings: (permission) => window.nora.computerUse.openPermissionSettings(permission),
  resumeBrowserPause: (promptId, userInput) => window.nora.computerUse.resumeBrowserPause(promptId, userInput),
  cancelBrowserPause: (promptId) => window.nora.computerUse.cancelBrowserPause(promptId),
  onPromptsChanged: (listener) => window.nora.computerUse.onPromptsChanged(listener),
  onStatusChanged: (listener) => window.nora.computerUse.onStatusChanged(listener),
  onOpenBrowserTab: (listener) => window.nora.computerUse.onOpenBrowserTab(listener),
  onCloseBrowserTab: (listener) => window.nora.computerUse.onCloseBrowserTab(listener),
  onBrowserActivity: (listener) => window.nora.computerUse.onBrowserActivity(listener),
  onBrowserPauseChanged: (listener) => window.nora.computerUse.onBrowserPauseChanged(listener)
};
