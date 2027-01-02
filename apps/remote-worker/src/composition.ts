import { createClerkMetadataApi, createDirectoryStore } from "./clerk/directoryStore";
import { createServerBotsTrialStore } from "./clerk/serverBotsTrialStore";
import { createCloudflareClient } from "./cloudflare/client";
import { parseWorkerConfig } from "./env";
import { createPlanService } from "./plan/service";
import { createProvisioningService } from "./provisioning/service";
import type { TunnelMaintenanceProvider, TunnelProvider } from "./types/cloudflare.types";
import type { RuntimeDirectoryStore } from "./types/directoryStore.types";
import type { WorkerBindings, WorkerConfig } from "./types/env.types";
import type { PlanService } from "./types/plan.types";
import type { ProvisioningService, RandomSource } from "./types/provisioning.types";
import type { SetupAlarmDeps } from "./types/serverSetup.types";

/** Services wired the same way for requests, the daily cleanup and a setup's alarm. */
export const cryptoRandom: RandomSource = { bytes: (length) => crypto.getRandomValues(new Uint8Array(length)) };

export function plansFor(config: WorkerConfig, env: WorkerBindings, clerk = createClerkMetadataApi(config.clerkSecretKey)): PlanService {
  return createPlanService({
    billing: env.PLUS ?? null,
    trials: createServerBotsTrialStore(clerk),
    clock: { now: () => new Date() },
    freeRuntimes: config.maxRuntimesPerUser,
    serverBotsTrialDays: config.serverBotsTrialDays,
    upgradeUrl: config.plusUrl
  });
}

export function tunnelsFor(config: WorkerConfig): TunnelProvider & TunnelMaintenanceProvider {
  return createCloudflareClient({
    apiToken: config.cloudflareApiToken,
    accountId: config.cloudflareAccountId,
    zoneId: config.cloudflareZoneId,
    // Wrapped so `fetch` is never invoked detached from the global (Workers throws "Illegal invocation").
    fetch: (input, init) => fetch(input, init)
  });
}

export function provisioningFor(config: WorkerConfig, { directory, tunnels, plans }: {
  readonly directory: RuntimeDirectoryStore; readonly tunnels: TunnelProvider; readonly plans: PlanService;
}): ProvisioningService {
  return createProvisioningService({
    store: directory,
    tunnels,
    clock: { now: () => new Date() },
    random: cryptoRandom,
    hostnameSecret: config.hostnameSecret,
    hostnameSuffix: config.runtimeHostnameSuffix,
    maxRuntimesPerUser: config.maxRuntimesPerUser,
    maxRuntimes: plans.maxRuntimes
  });
}

export function setupAlarmServices(env: WorkerBindings): Omit<SetupAlarmDeps, "core"> {
  const config = parseWorkerConfig(env);
  if (config === null) throw new Error("Service misconfigured");
  const clerk = createClerkMetadataApi(config.clerkSecretKey);
  const tunnels = tunnelsFor(config);
  return { tunnels, provisioning: provisioningFor(config, { directory: createDirectoryStore(clerk), tunnels, plans: plansFor(config, env, clerk) }) };
}
