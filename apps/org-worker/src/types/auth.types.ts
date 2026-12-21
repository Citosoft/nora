import type { ServerTokenJwks } from "@shared/types/org-server/serverTokens.types";
import type { Actor, Clock } from "./core.types";

export interface TokenVerifier {
  /** Null for any invalid token; callers answer a uniform 401. */
  verify(token: string): Promise<Actor | null>;
}

export interface ServerTokenVerifierDeps {
  readonly issuer: string;
  /** This server's own origin; tokens for any other server are refused. */
  readonly audience: string;
  readonly fetchJwks: () => Promise<ServerTokenJwks>;
  readonly clock: Clock;
}
