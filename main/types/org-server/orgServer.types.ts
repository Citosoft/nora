import type { AccountSession } from "@main/types/account/session.types";
import type { OrgAction, OrgActionKind, OrgActionResult } from "@shared/types/org-server/actions.types";
import type { OrgServerErrorCode, OrgServerEvent } from "@shared/types/org-server/activity.types";
import type { IssueServerTokenResponse } from "@shared/types/org-server/serverTokens.types";
import type { OrgDiscovery } from "@shared/types/org-server/organizations.types";

export interface ServerTokenCacheOptions {
  session(): AccountSession | null;
  issue(session: AccountSession, audience: string, signal: AbortSignal): Promise<IssueServerTokenResponse>;
  now(): number;
}

/** Server tokens per signed-in session and server origin, refreshed before they expire. */
export interface ServerTokenCache {
  token(audience: string, signal: AbortSignal): Promise<string>;
  /** Drops a cached token the server refused (for example after a signing key rotation). */
  invalidate(audience: string, token: string): void;
  clear(): void;
}

export interface OrgServerClientOptions {
  /** Normalized server origin. */
  origin: string;
  fetch: typeof fetch;
  tokens: Pick<ServerTokenCache, "token" | "invalidate">;
}

export interface OrgServerClient {
  readonly origin: string;
  discover(signal: AbortSignal): Promise<OrgDiscovery>;
  run<K extends OrgActionKind>(action: Extract<OrgAction, { kind: K }>, signal: AbortSignal): Promise<OrgActionResult<K>>;
}

/** A failure an org server reported, or `code: null` when it could not be reached or answered unexpectedly. */
export interface OrgServerFailure {
  code: OrgServerErrorCode | null;
  message: string;
}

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
