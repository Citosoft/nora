import type { AccountPlans, BillingService, PlusService } from "./billing.types";
import type { OrgHub } from "../cloudflare/orgHub";
import type { UserHub } from "../cloudflare/userHub";

/** Raw bindings. Values are validated by `parseOrgWorkerConfig` before use. */
export interface OrgWorkerBindings {
  readonly PUBLIC_ORIGIN?: string;
  readonly SERVER_NAME?: string;
  readonly TOKEN_ISSUER?: string;
  readonly JWKS_URL?: string;
  /** Turns on the web admin at `/admin`. Clerk only accepts origins Nora has registered. */
  readonly CLERK_PUBLISHABLE_KEY?: string;
  /** The built web admin (`apps/org-web/dist`). */
  readonly ASSETS?: Fetcher;
  readonly ORG_HUB: DurableObjectNamespace<OrgHub>;
  readonly USER_HUB: DurableObjectNamespace<UserHub>;
  /** Nora Cloud only: its operator's list of organisations. Without it nothing is reported anywhere. */
  readonly DIRECTORY?: D1Database;
  /** Nora Cloud only: its private billing service. Without it this server never charges and shows no billing. */
  readonly BILLING?: BillingService;
  /** Nora Cloud only: sells people their own Nora Plus. */
  readonly PLUS?: PlusService;
  /** Nora Cloud only: says how long someone's free trial of bots on servers lasts. */
  readonly ACCOUNT_PLANS?: AccountPlans;
  /** Optional: Nora Cloud sets a Workers rate limit; self-hosted servers usually do not. */
  readonly RATE_LIMITER?: RateLimit;
}

export interface OrgWorkerConfig {
  /** This server's own origin, the audience every server token must name. */
  readonly publicOrigin: string;
  readonly serverName: string;
  readonly tokenIssuer: string;
  readonly jwksUrl: string;
  readonly clerkPublishableKey: string | null;
}
