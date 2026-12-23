import type { ReactNode, RefObject } from "react";
import type { BrowserViewport, OpenBrowserTabEvent } from "@shared/ipc/types/computerUseGateway.types";

export interface AgentBrowserPeekCardProps {
  onExpand: (projectId: string | null, url: string) => void;
}

export interface FloatingAgentWebview {
  agentTabId: OpenBrowserTabEvent["agentTabId"];
  projectId: OpenBrowserTabEvent["projectId"];
  initialUrl: string;
  viewport: BrowserViewport;
}

export type WebviewWithId = HTMLWebViewElement & {
  getWebContentsId?: () => number;
};

export interface AgentBrowserViewportProps {
  session: FloatingAgentWebview;
  webviewRef: RefObject<HTMLWebViewElement | null>;
  interactive: boolean;
  /** Overlays drawn over the page area. */
  children?: ReactNode;
}
