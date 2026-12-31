import type { ConversationCursorHint, ConversationGatewayReply, ConversationWatchReceipt } from "@shared/ipc/types/conversationGateway.types";
import type { ExecutionHost } from "@main/execution/host";
import type { ConversationEndpoint, LocalHostServices } from "./endpoint.types";
import type { McpAppFrameServer } from "./mcpApp.types";

export type ConversationReadHost = Pick<ExecutionHost, "reference" | "externalSessions" | "header" | "context" | "summaries" | "conversationHistory" | "history" | "catalog" | "outputFile" | "outputs">;
export type ConversationHost = ConversationReadHost & LocalHostServices & Pick<ExecutionHost, "environmentId" | "execute" | "subscribe" | "eventCursor">;
export type ConversationReplyValue = Extract<ConversationGatewayReply, { ok: true }>["value"];
export interface GatewayDependencies { resolveEndpoint: (environmentId: string) => ConversationEndpoint | null }
export interface WatchHandle { receipt: ConversationWatchReceipt; cancel: () => void }
export interface NavigationStart { isMainFrame: boolean; isSameDocument: boolean }
export interface ConversationSubscriber {
  id: number;
  isDestroyed(): boolean;
  send(channel: string, payload: ConversationCursorHint): void;
  once(event: "destroyed" | "render-process-gone", listener: () => void): void;
  /** Fires for every frame, widget iframes included, and also for navigations that are then blocked and leave the page in place. */
  on(event: "did-start-navigation", listener: (details: NavigationStart) => void): void;
  /** Fires once a new page has replaced the window's own; never for frames or same-page navigation. */
  on(event: "did-navigate", listener: () => void): void;
  removeListener(event: "destroyed" | "render-process-gone", listener: () => void): void;
  removeListener(event: "did-start-navigation", listener: (details: NavigationStart) => void): void;
  removeListener(event: "did-navigate", listener: () => void): void;
}
export interface ConversationInvocation { sender: ConversationSubscriber; senderFrame?: { url: string } | null }
export interface ConversationIpc {
  handle(channel: string, listener: (event: ConversationInvocation, payload: unknown) => Promise<ConversationGatewayReply>): void;
  removeHandler(channel: string): void;
}
export interface RegisterConversationDeps extends GatewayDependencies {
  ipc: ConversationIpc;
  /** Serves widget documents the host returns, so widget HTML never reaches the renderer. */
  mcpAppFrames: Pick<McpAppFrameServer, "register">;
  isAllowedSender: (event: ConversationInvocation) => boolean;
  /** Shows a validated tool output file with the operating system. */
  openOutputFile: (filePath: string) => Promise<void>;
}
export interface WatchSession extends WatchHandle {
  fingerprint: string;
}
export interface WindowSubscriptions {
  sender: ConversationSubscriber;
  watches: Map<string, WatchSession>;
  onClosed: () => void;
  /** Watches opened by the page a navigation may replace; the next page's own watches are not among them. */
  leaving: ReadonlySet<string>;
  onNavigationStart: (details: NavigationStart) => void;
  onNavigated: () => void;
}
