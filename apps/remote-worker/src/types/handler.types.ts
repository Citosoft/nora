import type { SessionTokenVerifier } from "./auth.types";
import type { ProvisioningService } from "./provisioning.types";
import type { PushService } from "./push.types";
import type { RateLimiter } from "./rateLimit.types";
import type { ServerTokenService } from "./serverTokens.types";

export interface DirectoryHandlerDeps {
  readonly allowedOrigins: readonly string[];
  /** Org web admin origins: they may request a server token for themselves and nothing else. */
  readonly serverSignInOrigins: readonly string[];
  readonly verifier: SessionTokenVerifier;
  readonly rateLimiter: RateLimiter;
  readonly service: ProvisioningService;
  readonly push: PushService;
  readonly serverTokens: ServerTokenService;
}
