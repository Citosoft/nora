import type { TokenVerifier } from "./auth.types";
import type { AccountPlans, BillingService, PlusService } from "./billing.types";
import type { ApprovalWebhookNotification, IdSource } from "./core.types";
import type { WebAdminDeps } from "./webAdmin.types";
import type { OrgHubPort, UserHubPort } from "./operations.types";

/** Returns true when the caller may proceed. Self-hosted servers without a limiter allow everything. */
export interface RateLimiter {
  allow(key: string): Promise<boolean>;
}

export interface OrgHandlerDeps {
  readonly serverName: string;
  /** This server's own origin, used to build the app link on join pages. */
  readonly publicOrigin: string;
  /** Null when this server has no web admin; `/admin` is then not found. */
  readonly webAdmin: WebAdminDeps | null;
  /** Null on every server that does not charge, which is all of them except Nora Cloud. */
  readonly billing: BillingService | null;
  /** Null on every server that does not sell Nora Plus. */
  readonly plus: PlusService | null;
  readonly accountPlans: AccountPlans | null;
  readonly verifier: TokenVerifier;
  readonly rateLimiter: RateLimiter;
  readonly orgs: (orgId: string) => OrgHubPort;
  readonly users: (userId: string) => UserHubPort;
  readonly ids: IdSource;
  /** A fresh secret invite code. */
  readonly inviteCode: () => string;
  /** Optional outgoing approval webhook dispatcher (Slack/Teams/generic). */
  readonly dispatchWebhook?: (notification: ApprovalWebhookNotification, publicOrigin: string) => Promise<void>;
  /** Optional background task scheduler (e.g. Cloudflare `ctx.waitUntil`). */
  readonly waitUntil?: (promise: Promise<unknown>) => void;
}
