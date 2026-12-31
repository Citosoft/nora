import { serverTokenJwksSchema } from "@shared/org-server/serverTokens";
import { createServerTokenVerifier } from "./auth/serverTokenVerifier";
import { bindingRateLimiter, cloudflareOrgHub, cloudflareUserHub } from "./cloudflare/ports";
import { cloudflareWebAdmin } from "./cloudflare/webAdmin";
import { parseOrgWorkerConfig } from "./config";
import { randomIds, randomInviteCode } from "./core/randomIds";
import { createOrgHandler } from "./handler";
import { errorResponse } from "./http/responses";
import { dispatchApprovalWebhook } from "./http/webhookDispatch";
import type { TokenVerifier } from "./types/auth.types";
import type { OrgWorkerBindings } from "./types/env.types";

export { DirectoryCatchUp } from "./cloudflare/directoryCatchUp";
export { OrgHub } from "./cloudflare/orgHub";
export { UserHub } from "./cloudflare/userHub";

/** Module scope survives between requests on a warm isolate, so the issuer's keys are fetched rarely. */
let verifier: { readonly key: string; readonly value: TokenVerifier } | null = null;

function verifierFor(issuer: string, audience: string, jwksUrl: string): TokenVerifier {
  const key = `${issuer}|${audience}|${jwksUrl}`;
  if (verifier?.key === key) return verifier.value;
  const value = createServerTokenVerifier({
    issuer,
    audience,
    clock: { now: () => new Date() },
    async fetchJwks() {
      const response = await fetch(jwksUrl, { headers: { Accept: "application/json" } });
      if (!response.ok) throw new Error(`Key fetch failed with ${response.status}`);
      return serverTokenJwksSchema.parse(await response.json());
    }
  });
  verifier = { key, value };
  return value;
}

/** Composition root for Cloudflare and `workerd`: validates config and wires real adaptors into the handler. */
export default {
  async fetch(request: Request, env: OrgWorkerBindings, ctx: ExecutionContext): Promise<Response> {
    const config = parseOrgWorkerConfig(env);
    if (config === null) return errorResponse("internal", "Server misconfigured.");
    const handle = createOrgHandler({
      serverName: config.serverName,
      publicOrigin: config.publicOrigin,
      webAdmin: cloudflareWebAdmin(env, config),
      billing: env.BILLING ?? null,
      plus: env.PLUS ?? null,
      accountPlans: env.ACCOUNT_PLANS ?? null,
      verifier: verifierFor(config.tokenIssuer, config.publicOrigin, config.jwksUrl),
      rateLimiter: bindingRateLimiter(env.RATE_LIMITER),
      orgs: (orgId) => cloudflareOrgHub(env, orgId),
      users: (userId) => cloudflareUserHub(env, userId),
      ids: randomIds,
      inviteCode: randomInviteCode,
      dispatchWebhook: (notification, publicOrigin) => dispatchApprovalWebhook(notification, publicOrigin),
      waitUntil: (promise) => ctx.waitUntil(promise)
    });
    return handle(request);
  }
} satisfies ExportedHandler<OrgWorkerBindings>;
