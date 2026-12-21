import type { OrgHub } from "../cloudflare/orgHub";
import type { UserHub } from "../cloudflare/userHub";

/** Raw bindings. Values are validated by `parseOrgWorkerConfig` before use. */
export interface OrgWorkerBindings {
  readonly PUBLIC_ORIGIN?: string;
  readonly SERVER_NAME?: string;
  readonly TOKEN_ISSUER?: string;
  readonly JWKS_URL?: string;
  readonly ORG_HUB: DurableObjectNamespace<OrgHub>;
  readonly USER_HUB: DurableObjectNamespace<UserHub>;
  /** Optional: Nora Cloud sets a Workers rate limit; self-hosted servers usually do not. */
  readonly RATE_LIMITER?: RateLimit;
}

export interface OrgWorkerConfig {
  /** This server's own origin, the audience every server token must name. */
  readonly publicOrigin: string;
  readonly serverName: string;
  readonly tokenIssuer: string;
  readonly jwksUrl: string;
}
