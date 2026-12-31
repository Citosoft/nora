import type {
  AgentSkillInstallOutputEvent,
  AutoUpdateStatus,
  ForgeOAuthDevicePrompt,
  LocalTerminalState,
  VercelRuntimeLogStreamEvent
} from "@shared/appTypes";
import type { WindowState } from "@shared/ipc/types/systemGateway.types";
import type { BrowserWindow, WebContents, WebFrameMain } from "electron";

export interface MainWindowNotificationTarget {
  isDestroyed: BrowserWindow["isDestroyed"];
  webContents: {
    isDestroyed: WebContents["isDestroyed"];
    mainFrame: Pick<WebFrameMain, "isDestroyed" | "detached" | "send">;
  };
}

export interface MainWindowNotificationsDeps {
  getMainWindow: () => MainWindowNotificationTarget | null;
  getWindowState: () => WindowState;
  workspaceLoadingTimingByProject: Map<string, { startedAt: number; lastStepAt: number }>;
}

export interface MainWindowNotifications {
  notifyWindowStateChanged: () => void;
  notifyAppClosingProgress: (payload: { detail: string; command: string | null }) => void;
  notifyTerminalData: (sessionId: string, data: string) => void;
  notifyLocalTerminalChanged: (state: LocalTerminalState | null) => void;
  notifyRemoteMountOutput: (line: string) => void;
  notifyToolSkillInstallOutput: (payload: AgentSkillInstallOutputEvent) => void;
  notifyWorkspaceTasksChanged: (projectId: string) => void;
  notifyWorkspaceLoadingProgress: (payload: { projectId: string; detail: string; command: string | null }) => void;
  notifyVercelRuntimeLogEvent: (payload: VercelRuntimeLogStreamEvent) => void;
  notifyAutoUpdateStatus: (payload: AutoUpdateStatus) => void;
  notifyForgeOAuthDevicePrompt: (payload: ForgeOAuthDevicePrompt) => void;
}

