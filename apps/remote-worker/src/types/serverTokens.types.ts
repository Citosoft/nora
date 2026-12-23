import type { IssueServerTokenResponse, ServerTokenJwks, ServerTokenPrivateJwk } from "@shared/types/org-server/serverTokens.types";

/** Identity details copied into a server token so org servers can show who a member is without calling Clerk. */
export interface NoraUserProfile {
  readonly email: string | null;
  readonly emailVerified: boolean;
  readonly name: string | null;
}

export interface NoraUserProfileSource {
  get(userId: string): Promise<NoraUserProfile>;
}

export interface ServerTokenServiceDeps {
  readonly issuer: string;
  readonly signingKey: ServerTokenPrivateJwk | null;
  readonly profiles: NoraUserProfileSource;
  readonly clock: { now(): Date };
}

export interface ServerTokenService {
  issue(userId: string, audience: string, lifetimeSeconds: number): Promise<IssueServerTokenResponse>;
  /** Null when no signing key is configured; the rest of the Worker keeps serving. */
  jwks(): ServerTokenJwks | null;
}
