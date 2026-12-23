import type { OrgAction, OrgActionKind, OrgActionResult } from "./actions.types";
import type { OrgServerErrorCode } from "./activity.types";
import type { OrgDiscovery } from "./organizations.types";
import type { IssueServerTokenResponse } from "./serverTokens.types";

/** The signed-in Nora session a server token is exchanged for. */
export interface ServerTokenSession {
  readonly userId: string;
  readonly sessionId: string;
}

export interface ServerTokenCacheOptions<S extends ServerTokenSession> {
  session(): S | null;
  issue(session: S, audience: string, signal: AbortSignal): Promise<IssueServerTokenResponse>;
  now(): number;
  /** A token is replaced once less than this much of its lifetime remains. */
  refreshMarginMs: number;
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
