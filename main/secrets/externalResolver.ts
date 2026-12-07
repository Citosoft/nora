import { execFile as nodeExecFile } from "node:child_process";
import { promisify } from "node:util";
import type {
  ExternalSecretProviderConfig,
  ExternalSecretReference,
  ExternalSecretsSettings
} from "@shared/types/secrets/externalSecretProviders.types";
import type { SecretSummary } from "@shared/types/secrets/secrets.types";
import type { ExternalSecretResolver, ExternalSecretResolverOptions } from "@main/types/secrets/secrets.types";

const execFileAsync = promisify(nodeExecFile);
const RESOLVE_TIMEOUT_MS = 15_000;

async function defaultRunOnePasswordRead(executablePath: string, reference: string): Promise<string> {
  try {
    const { stdout } = await execFileAsync(executablePath, ["read", "--no-newline", reference], {
      timeout: RESOLVE_TIMEOUT_MS,
      windowsHide: true
    });
    return stdout;
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes("ENOENT")) {
      throw new Error(`1Password CLI ("${executablePath}") was not found. Install the 1Password CLI or set its path in Settings → Vault.`);
    }
    throw new Error(`1Password could not read "${reference}". Make sure the 1Password app is unlocked and CLI integration is enabled.`);
  }
}

/**
 * Resolves secret references configured against external secret providers (1Password CLI or host environment).
 * Values are resolved on demand only when a user-approved command or provider instance needs them.
 */
export function createExternalSecretResolver(
  readSettings: () => ExternalSecretsSettings,
  options: ExternalSecretResolverOptions = {}
): ExternalSecretResolver {
  const readOnePassword = options.readOnePassword ?? defaultRunOnePasswordRead;
  const readEnv = options.readEnv ?? ((name: string) => process.env[name]);
  const now = options.now ?? (() => new Date().toISOString());

  const findReference = (name: string, projectId: string | null): { ref: ExternalSecretReference; provider: ExternalSecretProviderConfig } | null => {
    const settings = readSettings();
    const providers = new Map(settings.providers.filter((entry) => entry.enabled).map((entry) => [entry.id, entry]));
    const matched =
      (projectId ? settings.references.find((entry) => entry.name === name && entry.projectId === projectId && providers.has(entry.providerId)) : undefined)
      ?? settings.references.find((entry) => entry.name === name && entry.projectId === null && providers.has(entry.providerId));
    if (!matched) return null;
    const provider = providers.get(matched.providerId);
    return provider ? { ref: matched, provider } : null;
  };

  return {
    list(projectId: string): SecretSummary[] {
      const settings = readSettings();
      const enabledIds = new Set(settings.providers.filter((entry) => entry.enabled).map((entry) => entry.id));
      const providersById = new Map(settings.providers.map((entry) => [entry.id, entry]));
      const visible = settings.references.filter(
        (entry) => enabledIds.has(entry.providerId) && (entry.projectId === null || entry.projectId === projectId)
      );
      const names = [...new Set(visible.map((entry) => entry.name))].sort();
      const timestamp = now();
      return names.flatMap((name): SecretSummary[] => {
        const chosen = visible.find((entry) => entry.name === name && entry.projectId === projectId)
          ?? visible.find((entry) => entry.name === name && entry.projectId === null);
        if (!chosen) return [];
        const providerLabel = providersById.get(chosen.providerId)?.label ?? "External";
        const purpose = chosen.purpose ? `${chosen.purpose} (${providerLabel})` : `External secret (${providerLabel})`;
        return [{ name: chosen.name, purpose, scope: chosen.projectId ? "workspace" : "everywhere", updatedAt: timestamp }];
      });
    },
    async resolve(name: string, projectId: string | null): Promise<string | null> {
      const match = findReference(name, projectId);
      if (!match) return null;
      const { ref, provider } = match;
      if (provider.kind === "onepassword") {
        const value = await readOnePassword(provider.executablePath || "op", ref.reference);
        if (!value) throw new Error(`1Password returned an empty value for ${name}.`);
        return value;
      }
      const envValue = readEnv(ref.reference);
      if (!envValue) {
        throw new Error(`Environment variable "${ref.reference}" (mapped to ${name}) is not set.`);
      }
      return envValue;
    }
  };
}
