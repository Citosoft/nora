import type {
  ComputerUseAuthAnswer,
  ComputerUseAuthPrompt,
  ComputerUseStatus
} from "@shared/types/computer-use/computerUse.types";

export type ComputerUsePermissionPane = "accessibility" | "screen-recording";

export type ComputerUseGatewayRequest =
  | { kind: "status" }
  | { kind: "pending" }
  | { kind: "install-driver" }
  | { kind: "revoke-window"; windowId: string }
  | { kind: "revoke-all" }
  | { kind: "open-permission-settings"; permission: ComputerUsePermissionPane }
  | { kind: "resume-browser-pause"; promptId: string; userInput?: string }
  | { kind: "cancel-browser-pause"; promptId: string }
  | ComputerUseAuthAnswer;

export type ComputerUseGatewayReply =
  | { ok: true; status: ComputerUseStatus }
  | { ok: false; message: string };

/** Page layout size in CSS pixels, independent of how large the page is drawn on screen. */
export interface BrowserViewport {
  width: number;
  height: number;
}

export interface OpenBrowserTabEvent {
  projectId: string | null;
  url: string;
  agentTabId: string;
  viewport: BrowserViewport;
}

export interface CloseBrowserTabEvent {
  agentTabId: string;
}

export type BrowserPauseMode = "control" | "input";

export interface BrowserPausePrompt {
  id: string;
  conversationIds: string[];
  pageId: string;
  webContentsId?: number;
  mode: BrowserPauseMode;
  reason: string;
  inputLabel?: string;
  placeholder?: string;
  secret?: boolean;
  createdAt: string;
}

export interface BrowserAutomationActivityEvent {
  pageId: string;
  webContentsId: number;
  kind: "tab" | "offscreen";
  url: string;
  title: string;
  projectId?: string | null;
  action: string;
  active: boolean;
  updatedAt: string;
}

export interface ComputerUseBridge {
  getStatus: () => Promise<ComputerUseGatewayReply>;
  installDriver: () => Promise<ComputerUseGatewayReply>;
  answerPrompt: (answer: ComputerUseAuthAnswer) => Promise<ComputerUseGatewayReply>;
  revokeWindow: (windowId: string) => Promise<ComputerUseGatewayReply>;
  revokeAllWindows: () => Promise<ComputerUseGatewayReply>;
  openPermissionSettings: (permission: ComputerUsePermissionPane) => Promise<ComputerUseGatewayReply>;
  resumeBrowserPause: (promptId: string, userInput?: string) => Promise<ComputerUseGatewayReply>;
  cancelBrowserPause: (promptId: string) => Promise<ComputerUseGatewayReply>;
  onPromptsChanged: (listener: (prompts: ComputerUseAuthPrompt[]) => void) => () => void;
  onStatusChanged: (listener: (status: ComputerUseStatus) => void) => () => void;
  onOpenBrowserTab: (listener: (event: OpenBrowserTabEvent) => void) => () => void;
  onCloseBrowserTab: (listener: (event: CloseBrowserTabEvent) => void) => () => void;
  onBrowserActivity: (listener: (event: BrowserAutomationActivityEvent) => void) => () => void;
  onBrowserPauseChanged: (listener: (prompts: BrowserPausePrompt[]) => void) => () => void;
}
