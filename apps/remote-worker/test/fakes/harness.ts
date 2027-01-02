import { createAccountEvents } from "../../src/clerk/accountEvents";
import type { PlusBilling } from "../../src/types/plan.types";
import { SERVER_TOKEN_ISSUER } from "@shared/org-server/constants";
import { PUSH_LIMITS } from "@shared/remote-access/push";
import { createDirectoryStore } from "../../src/clerk/directoryStore";
import { createPushDeviceStore } from "../../src/clerk/pushDeviceStore";
import { createServerBotsTrialStore } from "../../src/clerk/serverBotsTrialStore";
import { createDirectoryHandler } from "../../src/handler";
import { createPlanService } from "../../src/plan/service";
import { createProvisioningService } from "../../src/provisioning/service";
import { createPushService } from "../../src/push/service";
import type { SessionTokenVerifier, VerifiedSessionClaims } from "../../src/types/auth.types";
import type { RateLimiter, RateLimitScope } from "../../src/types/rateLimit.types";
import { FakeClerkMetadata } from "./fakeClerkMetadata";
import { FakeExpoPushClient } from "./fakeExpoPushClient";
import { FakeTunnelProvider } from "./fakeTunnelProvider";
import { createServerSetupService } from "../../src/server-setup/service";
import { FakeSetups } from "./fakeSetups";
import { createServerTokenService } from "../../src/server-tokens/service";
import { TEST_SERVER_TOKEN_KEY } from "./serverTokenKey";
import type { NoraUserProfile } from "../../src/types/serverTokens.types";
import type { Harness } from "../types/harness.types";

export const HOSTNAME_SECRET = "test-hostname-secret-0123456789abcdef";
export const SUFFIX = "remote.withnora.run";
export const WEB_ORIGIN = "https://app.withnora.run";
/** An org web admin, allowed only to sign in to itself. */
export const ADMIN_ORIGIN = "https://teams.withnora.run";
export const USER_A = "user_aaaaaaaaaaaaaaaaaaaaaaaaaaa";
export const USER_B = "user_bbbbbbbbbbbbbbbbbbbbbbbbbbb";
/** Profiles the fake Clerk returns: A has a verified email, B an unverified one. */
export const TEST_PROFILES: Readonly<Record<string, NoraUserProfile>> = {
  [USER_A]: { email: "ada@acme.com", emailVerified: true, name: "Ada Lovelace" },
  [USER_B]: { email: "bob@acme.com", emailVerified: false, name: null }
};
/** Whose keys a linked server checks its owner's devices with. */
export const TEST_ISSUER = "https://clerk.example.com";
export const INSTALL_1 ="install-1111111111111111";
export const INSTALL_2 = "install-2222222222222222";
export const INSTALL_3 = "install-3333333333333333";
export const INSTALL_4 = "install-4444444444444444";

/** Header-shaped JWTs; the fake verifier maps them to users. */
export const TOKENS = Object.freeze({
  userA: "aaa.bbb.ccc",
  userB: "ddd.eee.fff",
  /** User A, signed in on the org web admin. */
  userAOnAdmin: "jjj.kkk.lll",
  throws: "ggg.hhh.iii"
});

export class FakeRateLimiter implements RateLimiter {
  readonly denied = new Set<RateLimitScope>();
  readonly calls: Array<{ scope: RateLimitScope; key: string }> = [];

  async allow(scope: RateLimitScope, key: string): Promise<boolean> {
    this.calls.push({ scope, key });
    return !this.denied.has(scope);
  }
}

export function createFakeVerifier(): SessionTokenVerifier {
  const sessions = new Map<string, VerifiedSessionClaims>([
    [TOKENS.userA, { userId: USER_A, authorizedParty: null }],
    [TOKENS.userB, { userId: USER_B, authorizedParty: null }],
    [TOKENS.userAOnAdmin, { userId: USER_A, authorizedParty: ADMIN_ORIGIN }]
  ]);
  return {
    async verify(token) {
      const session = sessions.get(token);
      if (session === undefined) throw new Error("invalid token");
      return session;
    }
  };
}

/** Not a real secret: the signing key Clerk events are checked with here. */
export const WEBHOOK_SECRET = `whsec_${btoa("nora-test-webhook-signing-key")}`;

export function createHarness(options: { readonly maxRuntimesPerUser?: number; readonly expoConfigured?: boolean;
  readonly signingKeyConfigured?: boolean; readonly serverTokenIssuer?: string;
  readonly serverBotsTrialDays?: number; readonly upgradeUrl?: string; readonly webhookSecretConfigured?: boolean;
  readonly serverSetupsConfigured?: boolean } = {}): Harness {
  const clerk = new FakeClerkMetadata();
  const tunnels = new FakeTunnelProvider();
  const limiter = new FakeRateLimiter();
  let now = Date.parse("2026-11-16T10:00:00.000Z");
  let randomCounter = 0;
  const expo = new FakeExpoPushClient();
  const directory = createDirectoryStore(clerk);
  const plus = new Set<string>();
  const billing = { failing: false, plus };
  const answering = (): void => { if (billing.failing) throw new Error("billing is down"); };
  const plusBilling: PlusBilling = {
    standing: async (userId) => { answering(); return { active: plus.has(userId) }; },
    close: async (userId) => { answering(); plus.delete(userId); }
  };
  const plans = createPlanService({
    billing: plusBilling,
    trials: createServerBotsTrialStore(clerk),
    clock: { now: () => new Date(now) },
    freeRuntimes: options.maxRuntimesPerUser ?? 3,
    serverBotsTrialDays: options.serverBotsTrialDays ?? null,
    upgradeUrl: options.upgradeUrl ?? null
  });
  const service = createProvisioningService({
    store: directory,
    tunnels,
    clock: { now: () => new Date(now) },
    random: { bytes: (length) => new Uint8Array(length).fill(++randomCounter % 256) },
    hostnameSecret: HOSTNAME_SECRET,
    hostnameSuffix: SUFFIX,
    maxRuntimesPerUser: options.maxRuntimesPerUser ?? 3,
    maxRuntimes: plans.maxRuntimes
  });
  const push = createPushService({
    devices: createPushDeviceStore(clerk),
    directory,
    expo: options.expoConfigured === false ? null : expo,
    clock: { now: () => new Date(now) },
    maxDevicesPerUser: PUSH_LIMITS.maxDevicesPerUser
  });
  const setups = new FakeSetups({ now: () => new Date(now) });
  const handle = createDirectoryHandler({
    allowedOrigins: [WEB_ORIGIN],
    serverSignInOrigins: [ADMIN_ORIGIN],
    verifier: createFakeVerifier(),
    rateLimiter: limiter,
    accountEvents: createAccountEvents({ signingSecret: options.webhookSecretConfigured === false ? null : WEBHOOK_SECRET, billing: plusBilling }),
    service,
    plans,
    push,
    serverSetups: options.serverSetupsConfigured === false ? null : createServerSetupService({
      setups,
      provisioning: service,
      random: { bytes: (length) => new Uint8Array(length).fill(++randomCounter % 256) },
      issuer: TEST_ISSUER,
      maxRuntimes: plans.maxRuntimes
    }),
    serverTokens: createServerTokenService({
      issuer: options.serverTokenIssuer ?? SERVER_TOKEN_ISSUER,
      signingKey: options.signingKeyConfigured === false ? null : TEST_SERVER_TOKEN_KEY,
      profiles: { get: async (userId) => TEST_PROFILES[userId] ?? { email: null, emailVerified: false, name: null } },
      clock: { now: () => new Date(now) }
    })
  });
  return { clerk, tunnels, limiter, expo, service, setups, handle, billing, tick: (ms = 1000) => { now += ms; } };
}

export function apiRequest(
  method: string,
  path: string,
  options: { readonly token?: string | null; readonly body?: unknown; readonly origin?: string; readonly rawBody?: string } = {}
): Request {
  const headers = new Headers();
  const token = options.token === undefined ? TOKENS.userA : options.token;
  if (token !== null) headers.set("Authorization", `Bearer ${token}`);
  if (options.origin !== undefined) headers.set("Origin", options.origin);
  const init: RequestInit = { method, headers };
  if (options.rawBody !== undefined) init.body = options.rawBody;
  else if (options.body !== undefined) {
    headers.set("Content-Type", "application/json");
    init.body = JSON.stringify(options.body);
  }
  return new Request(`https://remote-api.withnora.run${path}`, init);
}

export function provisionBody(installationId: string, port = 47821, name = "Studio Mac"): Record<string, unknown> {
  return { installationId, name, environment: "desktop", port };
}
