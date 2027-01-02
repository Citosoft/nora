import type { ServerTokenPrivateJwk } from "@shared/types/org-server/serverTokens.types";
import type { PlusBilling } from "./plan.types";
import type { ServerSetupObject } from "../server-setup/setupObject";

/** Raw bindings Cloudflare passes to the Worker. Values are validated by `parseWorkerConfig` before use. */
export interface WorkerBindings {
  readonly CLERK_SECRET_KEY?: string;
  readonly CLERK_PUBLISHABLE_KEY?: string;
  readonly CLOUDFLARE_API_TOKEN?: string;
  readonly CLOUDFLARE_ACCOUNT_ID?: string;
  readonly CLOUDFLARE_ZONE_ID?: string;
  readonly HOSTNAME_SECRET?: string;
  readonly EXPO_ACCESS_TOKEN?: string;
  readonly CLERK_WEBHOOK_SIGNING_SECRET?: string;
  readonly SERVER_TOKEN_SIGNING_KEY?: string;
  readonly SERVER_TOKEN_ISSUER?: string;
  readonly RUNTIME_HOSTNAME_SUFFIX?: string;
  readonly MAX_RUNTIMES_PER_USER?: string;
  readonly ALLOWED_ORIGINS?: string;
  readonly SERVER_SIGN_IN_ORIGINS?: string;
  /** Days an account without Nora Plus can use bots on servers. Unset leaves them unlimited for everyone. */
  readonly SERVER_BOTS_TRIAL_DAYS?: string;
  /** Where people subscribe to Nora Plus. Unset hides every offer of it. */
  readonly PLUS_URL?: string;
  /** Nora's private billing service. Unset means nobody has Nora Plus. */
  readonly PLUS?: PlusBilling;
  readonly GENERAL_RATE_LIMITER?: RateLimit;
  readonly PROVISION_RATE_LIMITER?: RateLimit;
  readonly PUSH_RATE_LIMITER?: RateLimit;
  readonly SERVER_SETUP_RATE_LIMITER?: RateLimit;
  readonly SERVER_SETUPS?: DurableObjectNamespace<ServerSetupObject>;
}

export interface WorkerConfig {
  readonly clerkSecretKey: string;
  readonly clerkPublishableKey: string;
  readonly cloudflareApiToken: string;
  readonly cloudflareAccountId: string;
  readonly cloudflareZoneId: string;
  readonly hostnameSecret: string;
  /** Null when the secret is unset: phones can still register, but sending answers `internal`. */
  readonly expoAccessToken: string | null;
  /** Null when unset: `/v1/webhooks/clerk` refuses everything, so deleting an account does not cancel Nora Plus. */
  readonly clerkWebhookSigningSecret: string | null;
  /** Null when unset: `/v1/server-tokens` answers `internal` and the JWKS is not served. */
  readonly serverTokenSigningKey: ServerTokenPrivateJwk | null;
  readonly serverTokenIssuer: string;
  readonly runtimeHostnameSuffix: string;
  readonly maxRuntimesPerUser: number;
  readonly serverBotsTrialDays: number | null;
  readonly plusUrl: string | null;
  readonly allowedOrigins: readonly string[];
  /** Org web admin origins: they may request a server token for themselves and nothing else. */
  readonly serverSignInOrigins: readonly string[];
  readonly generalRateLimiter: RateLimit;
  readonly provisionRateLimiter: RateLimit;
  readonly pushRateLimiter: RateLimit;
  /** Counts servers using setup codes by network address, since they have no sign-in. */
  readonly serverSetupRateLimiter: RateLimit;
}
