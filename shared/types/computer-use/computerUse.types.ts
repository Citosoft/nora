export type DesktopPermissionState = "granted" | "denied" | "unknown";

export interface DesktopPermissionsStatus {
  accessibility: DesktopPermissionState;
  screenRecording: DesktopPermissionState;
}

export interface DesktopWindowBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Normalized metadata for an OS desktop window (never carries window contents or screenshots). */
export interface DesktopWindowInfo {
  id: string;
  appName: string;
  title: string;
  pid?: number;
  focused?: boolean;
  bounds?: DesktopWindowBounds;
}

/** How long a user's per-window computer-use approval lasts (never persisted across app restarts). */
export type ComputerUseGrantScope = "thread" | "session";

export interface AuthorizedWindowGrant {
  windowId: string;
  appName: string;
  windowTitle: string;
  scope: ComputerUseGrantScope;
  conversationId?: string;
  grantedAt: string;
}

/** A thread-facing prompt while an OS computer-use tool call waits for per-window user authorization. */
export interface ComputerUseAuthPrompt {
  id: string;
  /** Asking thread first, then ancestor threads so a parent chat can display a worker/bot prompt. */
  conversationIds: string[];
  windowId: string;
  appName: string;
  windowTitle: string;
  action: string;
  reason?: string;
  createdAt: string;
}

export type ComputerUseAuthAnswer =
  | { kind: "allow-thread"; promptId: string }
  | { kind: "allow-session"; promptId: string }
  | { kind: "decline"; promptId: string };

export type ComputerUseInstallPhase =
  | "idle"
  | "checking"
  | "downloading"
  | "verifying"
  | "extracting"
  | "complete"
  | "error";

export interface ComputerUseInstallProgress {
  phase: ComputerUseInstallPhase;
  message: string;
  version?: string;
  bytesReceived?: number;
  totalBytes?: number;
  percent?: number;
  error?: string;
}

export interface ComputerUseStatus {
  enabled: boolean;
  allowBots: boolean;
  driverAvailable: boolean;
  driverPath: string | null;
  driverError?: string;
  installProgress: ComputerUseInstallProgress;
  permissions: DesktopPermissionsStatus;
  authorizedWindows: AuthorizedWindowGrant[];
  pendingPrompts: ComputerUseAuthPrompt[];
}
