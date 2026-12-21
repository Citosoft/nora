import type { NoraBridge } from "@shared/ipc/types/noraBridge.types";
import type { AccountSessionBridge } from "@shared/types/account/account.types";
import type { IslandBridge } from "@shared/types/island/island.types";
import type * as React from "react";

declare global {
  const __NORA_IS_PRODUCTION__: boolean;
  /** Ids of the service families this build supplies an OAuth client for; never the credentials. */
  const __NORA_BUNDLED_OAUTH_FAMILIES__: readonly string[];
  const __NPM_PACKAGE_VERSION__: string;
  const __BUNDLED_RELEASE_NOTES__: { version: string; markdown: string };

  interface Window {
    nora: NoraBridge;
    noraAccount: AccountSessionBridge;
    /** Present only in the notch island's window. */
    noraIsland: IslandBridge;
  }

  interface ElectronDidNavigateEvent extends Event {
    url: string;
    isMainFrame: boolean;
  }

  interface ElectronPageTitleUpdatedEvent extends Event {
    title: string;
    explicitSet: boolean;
  }

  interface ElectronDidFailLoadEvent extends Event {
    errorCode: number;
    errorDescription: string;
    validatedURL: string;
    isMainFrame: boolean;
  }

  interface ElectronConsoleMessageEvent extends Event {
    message: string;
    level: number;
    line: number;
    sourceId: string;
  }

  interface ElectronWebviewElement extends HTMLElement {
    src: string;
    canGoBack(): boolean;
    canGoForward(): boolean;
    goBack(): void;
    goForward(): void;
    reload(): void;
    stop(): void;
    openDevTools(): void;
    getURL(): string;
    addEventListener(
      type: "did-start-loading" | "did-stop-loading",
      listener: (event: Event) => void,
      options?: boolean | AddEventListenerOptions
    ): void;
    addEventListener(
      type: "did-navigate" | "did-navigate-in-page",
      listener: (event: ElectronDidNavigateEvent) => void,
      options?: boolean | AddEventListenerOptions
    ): void;
    addEventListener(
      type: "page-title-updated",
      listener: (event: ElectronPageTitleUpdatedEvent) => void,
      options?: boolean | AddEventListenerOptions
    ): void;
    addEventListener(
      type: "did-fail-load",
      listener: (event: ElectronDidFailLoadEvent) => void,
      options?: boolean | AddEventListenerOptions
    ): void;
    addEventListener(
      type: "console-message",
      listener: (event: ElectronConsoleMessageEvent) => void,
      options?: boolean | AddEventListenerOptions
    ): void;
    removeEventListener(
      type: "did-start-loading" | "did-stop-loading",
      listener: (event: Event) => void,
      options?: boolean | EventListenerOptions
    ): void;
    removeEventListener(
      type: "did-navigate" | "did-navigate-in-page",
      listener: (event: ElectronDidNavigateEvent) => void,
      options?: boolean | EventListenerOptions
    ): void;
    removeEventListener(
      type: "page-title-updated",
      listener: (event: ElectronPageTitleUpdatedEvent) => void,
      options?: boolean | EventListenerOptions
    ): void;
    removeEventListener(
      type: "did-fail-load",
      listener: (event: ElectronDidFailLoadEvent) => void,
      options?: boolean | EventListenerOptions
    ): void;
    removeEventListener(
      type: "console-message",
      listener: (event: ElectronConsoleMessageEvent) => void,
      options?: boolean | EventListenerOptions
    ): void;
    executeJavaScript(code: string, userGesture?: boolean): Promise<unknown>;
  }

  interface HTMLWebViewElement extends ElectronWebviewElement {}

  namespace JSX {
    interface IntrinsicElements {
      webview: React.DetailedHTMLProps<React.HTMLAttributes<ElectronWebviewElement>, ElectronWebviewElement> & {
        src?: string;
        partition?: string;
        allowpopups?: string;
        webpreferences?: string;
      };
    }
  }
}

export { };
