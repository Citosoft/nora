import { AGENT_DEFINITIONS } from "@main/agentCatalog";
import { resolveLocalAgentCatalogFromEnvironment } from "@main/orchestrator/orchestratorModuleScope";
import type { LocalSoftwareUpdatesOptions, SoftwareUpdates } from "@main/types/software-updates/service.types";
import { readCliVersion } from "./cliVersion";
import { createNpmLatestVersionReader } from "./npmRegistry";
import { createReleasePageReader } from "./releasePage";
import { connectRuntimeProviders } from "./runtimeProviders";
import { runUpdateCommand } from "./runUpdate";
import { createSoftwareUpdates } from "./service";
import { updateMethodHost } from "./updateHost";
import { resolveUpdateMethod } from "./updateMethod";

/** The updates of the computer this runs on. Must load without Electron, so a server can use it. */
export function openLocalSoftwareUpdates({ onUpdated, runtime }: LocalSoftwareUpdatesOptions): SoftwareUpdates {
  const fromNpm = createNpmLatestVersionReader();
  const fromPage = createReleasePageReader();
  return createSoftwareUpdates({
    definitions: AGENT_DEFINITIONS, detect: (force) => resolveLocalAgentCatalogFromEnvironment({ force }),
    readInstalledVersion: readCliVersion, 
    fetchLatestVersion: async ({ npmPackage, releases }) => npmPackage ? fromNpm(npmPackage) : releases ? fromPage(releases) : null,
    method: (provider, executablePath) => resolveUpdateMethod(provider, executablePath, updateMethodHost),
    run: runUpdateCommand, onUpdated, ...connectRuntimeProviders(runtime), now: Date.now
  });
}
