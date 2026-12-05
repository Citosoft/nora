import type {
  AuthorizedWindowGrant,
  ComputerUseAuthPrompt,
  ComputerUseGrantScope,
  ComputerUseInstallProgress,
  ComputerUseStatus,
  DesktopPermissionsStatus,
  DesktopWindowInfo
} from "@shared/types/computer-use/computerUse.types";
import type { ComputerUseSettings } from "@shared/types/computer-use/settings.types";
import type { NoraToolContext } from "@main/types/nora-tools/noraTools.types";

export interface ComputerUseWindowStateOptions {
  includeScreenshot?: boolean;
  query?: string;
}

export interface ComputerUseWindowStateResult {
  window: DesktopWindowInfo;
  tree: string;
  screenshotBase64?: string;
  screenshotMimeType?: string;
}

export interface ComputerUseClickInput {
  windowId: string;
  elementToken?: string;
  x?: number;
  y?: number;
  button?: "left" | "right" | "middle";
  doubleClick?: boolean;
}

export interface ComputerUseTypeInput {
  windowId: string;
  text: string;
  elementToken?: string;
  submit?: boolean;
}

export interface ComputerUseKeyInput {
  windowId: string;
  key: string;
  modifiers?: readonly string[];
}

export interface ComputerUseScrollInput {
  windowId: string;
  deltaX?: number;
  deltaY: number;
  elementToken?: string;
  x?: number;
  y?: number;
}

/** Provider-agnostic OS desktop automation driver (implemented by `cuaDriver.ts`). */
export interface ComputerUseDriver {
  resolvedBinaryPath(): string | null;
  isAvailable(): boolean;
  checkPermissions(): Promise<DesktopPermissionsStatus>;
  listWindows(): Promise<DesktopWindowInfo[]>;
  getWindowState(windowId: string, options?: ComputerUseWindowStateOptions): Promise<ComputerUseWindowStateResult>;
  click(input: ComputerUseClickInput): Promise<string>;
  typeText(input: ComputerUseTypeInput): Promise<string>;
  pressKey(input: ComputerUseKeyInput): Promise<string>;
  scroll(input: ComputerUseScrollInput): Promise<string>;
  close(): Promise<void>;
}

export interface ComputerUseAuthStore {
  isAuthorized(windowId: string, conversationId: string): boolean;
  grant(input: {
    windowId: string;
    appName: string;
    windowTitle: string;
    scope: ComputerUseGrantScope;
    conversationId?: string;
  }): AuthorizedWindowGrant;
  revokeWindow(windowId: string): boolean;
  revokeAll(): void;
  clearConversation(conversationId: string): void;
  listGrants(): AuthorizedWindowGrant[];
}

export interface ComputerUseAuthPromptDraft {
  conversationIds: readonly string[];
  windowId: string;
  appName: string;
  windowTitle: string;
  action: string;
  reason?: string;
}

export type ComputerUseAuthPromptOutcome =
  | { kind: "allow-thread" }
  | { kind: "allow-session" }
  | { kind: "declined" }
  | { kind: "unanswered" };

export interface ComputerUseAuthPromptBrokerOptions {
  nextId: () => string;
  now: () => string;
  timeoutMs: number;
  onChanged: (prompts: ComputerUseAuthPrompt[]) => void;
}

export interface ComputerUseAuthPromptBroker {
  pending(): ComputerUseAuthPrompt[];
  get(id: string): ComputerUseAuthPrompt | undefined;
  ask(draft: ComputerUseAuthPromptDraft, signal: AbortSignal): Promise<ComputerUseAuthPromptOutcome>;
  settle(id: string, outcome: ComputerUseAuthPromptOutcome): void;
}

export interface ComputerUseServiceOptions {
  getSettings: () => ComputerUseSettings;
  driver: ComputerUseDriver;
  authStore: ComputerUseAuthStore;
  prompts: ComputerUseAuthPromptBroker;
  conversationIdsFor: (context: NoraToolContext) => readonly string[];
  installDriver?: (onProgress: (progress: ComputerUseInstallProgress) => void) => Promise<{ binaryPath: string; version: string }>;
  onStatusChanged?: (status: ComputerUseStatus) => void;
}

export interface ComputerUseService {
  getStatus(): Promise<ComputerUseStatus>;
  installDriver(): Promise<ComputerUseStatus>;
  pendingPrompts(): ComputerUseAuthPrompt[];
  answerPrompt(answer: { kind: "allow-thread" | "allow-session" | "decline"; promptId: string }): Promise<ComputerUseStatus>;
  revokeWindow(windowId: string): Promise<ComputerUseStatus>;
  revokeAllWindows(): Promise<ComputerUseStatus>;
  listWindows(context: NoraToolContext): Promise<DesktopWindowInfo[]>;
  getWindowState(windowId: string, options: ComputerUseWindowStateOptions, context: NoraToolContext, signal: AbortSignal): Promise<ComputerUseWindowStateResult>;
  click(input: ComputerUseClickInput, context: NoraToolContext, signal: AbortSignal): Promise<string>;
  typeText(input: ComputerUseTypeInput, context: NoraToolContext, signal: AbortSignal): Promise<string>;
  pressKey(input: ComputerUseKeyInput, context: NoraToolContext, signal: AbortSignal): Promise<string>;
  scroll(input: ComputerUseScrollInput, context: NoraToolContext, signal: AbortSignal): Promise<string>;
  close(): Promise<void>;
}
