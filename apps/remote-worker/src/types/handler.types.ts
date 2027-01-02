import type { AccountEvents } from "./accountEvents.types";
import type { SessionTokenVerifier } from "./auth.types";
import type { PlanService } from "./plan.types";
import type { ProvisioningService } from "./provisioning.types";
import type { PushService } from "./push.types";
import type { RateLimiter } from "./rateLimit.types";
import type { ServerSetupService } from "./serverSetup.types";
import type { ServerTokenService } from "./serverTokens.types";

export interface DirectoryHandlerDeps {
  readonly allowedOrigins: readonly string[];
  /** Org web admin origins: they may request a server token for themselves and nothing else. */
  readonly serverSignInOrigins: readonly string[];
  readonly verifier: SessionTokenVerifier;
  readonly rateLimiter: RateLimiter;
  readonly accountEvents: AccountEvents;
  readonly service: ProvisioningService;
  readonly plans: PlanService;
  readonly push: PushService;
  readonly serverTokens: ServerTokenService;
  /** Null when this deployment has nowhere to keep setups. */
  readonly serverSetups: ServerSetupService | null;
}
