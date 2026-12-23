import type { OrgServerEvent } from "@shared/types/org-server/activity.types";
import type { ServerTokenCache } from "@shared/types/org-server/client.types";

export interface OrgEventSocketHandlers {
  onOpen(): void;
  onMessage(text: string): void;
  /** Called once, whether the socket closed cleanly, failed to connect or errored. */
  onClose(code: number): void;
}

export interface OrgEventSocket {
  send(text: string): void;
  close(): void;
}

/** Opens a WebSocket with an Authorization header (which browser-style WebSocket APIs cannot send). */
export type OpenOrgEventSocket = (url: string, token: string, handlers: OrgEventSocketHandlers) => OrgEventSocket;

export interface Scheduler {
  setTimeout(callback: () => void, delayMs: number): { cancel(): void };
}

export interface OrgEventStreamOptions {
  origin: string;
  orgId: string;
  tokens: Pick<ServerTokenCache, "token" | "invalidate">;
  open: OpenOrgEventSocket;
  scheduler: Scheduler;
  random(): number;
  onEvent(event: OrgServerEvent): void;
  /** The stream stopped for good: the member was removed or the server no longer serves the org to them. */
  onEnded(): void;
  /** Reports a token or connection failure; the stream keeps retrying. */
  onError?(error: unknown): void;
}

export interface OrgEventStream {
  close(): void;
}
