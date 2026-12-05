import type { WebContents } from "electron";
import type { BrowserAutomationActivityEvent, BrowserPauseMode, BrowserPausePrompt } from "@shared/ipc/types/computerUseGateway.types";

export type BrowserPageKind = "tab" | "offscreen";

export interface BrowserPageInfo {
  id: string;
  title: string;
  url: string;
  kind: BrowserPageKind;
}

export type BrowserConsoleLevel = "log" | "info" | "warning" | "error";

export interface BrowserConsoleEntry {
  level: BrowserConsoleLevel;
  text: string;
  url?: string;
  line?: number;
  timestamp: string;
}

export interface CdpAxValue {
  type?: string;
  value?: string | number | boolean | null;
}

export interface CdpAxProperty {
  name: string;
  value?: CdpAxValue;
}

/** Subset of Chrome DevTools Protocol `Accessibility.AXNode` used to build compact page snapshots. */
export interface CdpAxNode {
  nodeId: string;
  ignored?: boolean;
  role?: CdpAxValue;
  name?: CdpAxValue;
  value?: CdpAxValue;
  description?: CdpAxValue;
  properties?: readonly CdpAxProperty[];
  childIds?: readonly string[];
  backendDOMNodeId?: number;
}

export interface FormattedAxTree {
  tree: string;
  refs: Map<string, number>;
  elementCount: number;
  truncated: boolean;
}

export interface BrowserSnapshotOptions {
  maxNodes?: number;
  interactiveOnly?: boolean;
}

export interface BrowserSnapshotResult {
  page: BrowserPageInfo;
  tree: string;
  elementCount: number;
  truncated: boolean;
}

export interface BrowserScreenshotResult {
  page: BrowserPageInfo;
  mimeType: "image/png";
  dataBase64: string;
  width: number;
  height: number;
}

export interface BrowserTargetInput {
  ref?: string;
  selector?: string;
  x?: number;
  y?: number;
}

export interface BrowserOpenOptions {
  width?: number;
  height?: number;
  /** Workspace shell project id so `browser_open` can open a visible tab inside Nora's Browser section. */
  projectId?: string | null;
  /** When true, always open a background offscreen BrowserWindow instead of a visible tab. */
  headless?: boolean;
}

export interface BrowserPauseRequestOptions {
  mode?: BrowserPauseMode;
  inputLabel?: string;
  placeholder?: string;
  /** Target element ref from `browser_snapshot` to fill directly when `mode === "input"`. */
  ref?: string;
  /** Target CSS selector to fill directly when `mode === "input"`. */
  selector?: string;
  /** Press Enter / submit the form after filling when `mode === "input"`. */
  submit?: boolean;
  /** Mask the in-thread input field (e.g. passwords, OTP codes). Value is never returned to the model either way. */
  secret?: boolean;
}

export interface BrowserPauseResult {
  page: BrowserPageInfo;
  outcome: "resumed" | "cancelled" | "unanswered";
  /** Describes which element was filled directly (never contains the user's input value). */
  filledTarget?: string;
}
export interface BrowserCdpServiceOptions {
  /** Requests the renderer to mount a live floating `<webview>` for `url`; returns true if the window accepted. */
  openVisibleTab?: (request: { projectId: string | null; url: string; agentTabId: string }) => boolean;
  /** Requests the renderer to unmount an agent-opened `<webview>` by its `agentTabId`. */
  closeVisibleTab?: (request: { agentTabId: string }) => boolean;
  /** Emitted whenever an agent starts or finishes controlling a browser page. */
  onBrowserActivity?: (event: BrowserAutomationActivityEvent) => void;
  /** Emitted whenever pending `browser_pause_for_user` prompts change. */
  onBrowserPauseChanged?: (prompts: BrowserPausePrompt[]) => void;
}

/**
 * Main-process browser control surface backed by Electron's built-in CDP (`webContents.debugger`).
 * Drives both user-visible `<webview>` tabs and agent-managed offscreen `BrowserWindow` pages.
 */
export interface BrowserControlService {
  registerWebview(contents: WebContents): void;
  listPages(): BrowserPageInfo[];
  openPage(url: string, options?: BrowserOpenOptions): Promise<BrowserPageInfo>;
  navigate(pageId: string, url: string): Promise<BrowserPageInfo>;
  snapshot(pageId: string, options?: BrowserSnapshotOptions): Promise<BrowserSnapshotResult>;
  click(pageId: string, target: BrowserTargetInput): Promise<{ page: BrowserPageInfo; describedTarget: string }>;
  fill(pageId: string, target: Pick<BrowserTargetInput, "ref" | "selector">, value: string, submit?: boolean): Promise<{ page: BrowserPageInfo; describedTarget: string }>;
  press(pageId: string, key: string, modifiers?: readonly string[]): Promise<{ page: BrowserPageInfo; key: string }>;
  evaluate(pageId: string, expression: string): Promise<{ page: BrowserPageInfo; output: string }>;
  screenshot(pageId: string, fullPage?: boolean): Promise<BrowserScreenshotResult>;
  consoleLogs(pageId: string, limit?: number): BrowserConsoleEntry[];
  pauseForUser(
    pageId: string,
    reason: string,
    conversationIds: readonly string[],
    signal: AbortSignal,
    options?: BrowserPauseRequestOptions
  ): Promise<BrowserPauseResult>;
  resolvePause(promptId: string, outcome: "resumed" | "cancelled", userInput?: string): boolean;
  closePage(pageId: string): Promise<boolean>;
  closeAllOffscreen(): Promise<void>;
}
