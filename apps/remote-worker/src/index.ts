import { WorkerEntrypoint } from "cloudflare:workers";
import { createDirectoryInventory } from "./clerk/inventory";
import { cleanupTunnels } from "./maintenance/cleanup";
import { createClerkVerifier } from "./auth";
import { createAccountEvents } from "./clerk/accountEvents";
import { createClerkMetadataApi, createDirectoryStore } from "./clerk/directoryStore";
import { createPushDeviceStore } from "./clerk/pushDeviceStore";
import { createClerkUserProfileSource } from "./clerk/userProfile";
import { cryptoRandom, plansFor, provisioningFor, tunnelsFor } from "./composition";
import { parseWorkerConfig } from "./env";
import { createDirectoryHandler } from "./handler";
import { errorResponse } from "./http/responses";
import { createExpoPushClient } from "./expo/pushClient";
import { createPushService } from "./push/service";
import { createBindingRateLimiter } from "./rateLimit";
import { createServerSetupService } from "./server-setup/service";
import { durableSetups } from "./server-setup/durableSetups";
import { createServerTokenService } from "./server-tokens/service";
import { clerkFrontendOrigin } from "@shared/clerk/publishableKey";
import { PUSH_LIMITS } from "@shared/remote-access/push";
import type { ServerBots } from "@shared/types/remote-access/plan.types";
import type { WorkerBindings } from "./types/env.types";

/** Composition root: validates bindings on every request and wires real adaptors into the handler. */
export default {
  async fetch(request: Request, env: WorkerBindings): Promise<Response> {
    try {
      return await handle(request, env);
    } catch {
      // Last-resort guard (e.g. an undecodable publishable key or a failing rate-limit binding): fail closed, generically.
      return errorResponse("internal", "Unexpected server error.");
    }
  },
  async scheduled(_event: ScheduledController, env: WorkerBindings): Promise<void> {
    const config = parseWorkerConfig(env);
    if (config === null) throw new Error("Relay cleanup misconfigured");
    const result = await cleanupTunnels({
      inventory: createDirectoryInventory(config.clerkSecretKey),
      store: createDirectoryStore(createClerkMetadataApi(config.clerkSecretKey)),
      tunnels: tunnelsFor(config),
      hostnameSuffix: config.runtimeHostnameSuffix,
      now: Date.now
    });
    console.log("Relay tunnel cleanup", result);
    if (result.failed > 0) throw new Error(`Relay cleanup failed for ${result.failed} tunnels; retry next run`);
  }
} satisfies ExportedHandler<WorkerBindings>;

export { ServerSetupObject } from "./server-setup/setupObject";

/** For Nora Cloud's org server, over a service binding only. It trusts its caller to pass the signed-in person's own ID. */
export class AccountPlans extends WorkerEntrypoint<WorkerBindings> {
  async serverBots(userId: string): Promise<ServerBots> {
    const config = parseWorkerConfig(this.env);
    if (config === null) throw new Error("Service misconfigured");
    return (await plansFor(config, this.env).read(userId)).serverBots;
  }
}

async function handle(request: Request, env: WorkerBindings): Promise<Response> {
  const config = parseWorkerConfig(env);
  if (config === null) return errorResponse("internal", "Service misconfigured.");

  const clerk = createClerkMetadataApi(config.clerkSecretKey);
  const directory = createDirectoryStore(clerk);
  const plans = plansFor(config, env, clerk);
  const service = provisioningFor(config, { directory, tunnels: tunnelsFor(config), plans });
  const push = createPushService({
    devices: createPushDeviceStore(clerk),
    directory,
    expo: config.expoAccessToken === null ? null
      : createExpoPushClient({ accessToken: config.expoAccessToken, fetch: (input, init) => fetch(input, init) }),
    clock: { now: () => new Date() },
    maxDevicesPerUser: PUSH_LIMITS.maxDevicesPerUser
  });

  const handler = createDirectoryHandler({
    allowedOrigins: config.allowedOrigins,
    serverSignInOrigins: config.serverSignInOrigins,
    verifier: createClerkVerifier({
      secretKey: config.clerkSecretKey,
      publishableKey: config.clerkPublishableKey,
      authorizedParties: [...config.allowedOrigins, ...config.serverSignInOrigins]
    }),
    rateLimiter: createBindingRateLimiter({
      general: config.generalRateLimiter,
      provisioning: config.provisionRateLimiter,
      push: config.pushRateLimiter,
      "server-setup": config.serverSetupRateLimiter
    }),
    accountEvents: createAccountEvents({ signingSecret: config.clerkWebhookSigningSecret, billing: env.PLUS ?? null }),
    service,
    plans,
    push,
    serverSetups: env.SERVER_SETUPS === undefined ? null : createServerSetupService({
      setups: durableSetups(env.SERVER_SETUPS),
      provisioning: service,
      random: cryptoRandom,
      issuer: clerkFrontendOrigin(config.clerkPublishableKey),
      maxRuntimes: plans.maxRuntimes
    }),
    serverTokens: createServerTokenService({
      issuer: config.serverTokenIssuer,
      signingKey: config.serverTokenSigningKey,
      profiles: createClerkUserProfileSource(config.clerkSecretKey),
      clock: { now: () => new Date() }
    })
  });
  return handler(request);
}
