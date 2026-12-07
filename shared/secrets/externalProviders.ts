import { z } from "zod";
import { secretNameSchema } from "@shared/secrets/contracts";
import type {
  ExternalSecretProviderConfig,
  ExternalSecretReference,
  ExternalSecretsSettings
} from "@shared/types/secrets/externalSecretProviders.types";

const ONE_PASSWORD_REF_PATTERN = /^op:\/\/[^/\s]+\/[^/\s]+(?:\/[^/\s]+)+$/;

export const DEFAULT_EXTERNAL_SECRETS_SETTINGS: ExternalSecretsSettings = {
  providers: [],
  references: []
};

const providerSchema = z.object({
  id: z.string().trim().min(1).max(64),
  kind: z.enum(["onepassword", "env"]),
  label: z.string().trim().min(1).max(80),
  enabled: z.boolean().default(true),
  vault: z.string().trim().min(1).optional(),
  executablePath: z.string().trim().min(1).optional()
});

const referenceSchema = z.object({
  name: secretNameSchema,
  purpose: z.string().trim().max(200).default(""),
  providerId: z.string().trim().min(1).max(64),
  reference: z.string().trim().min(1).max(512),
  projectId: z.string().min(1).nullable().default(null)
});

export function isOnePasswordReference(value: string): boolean {
  return ONE_PASSWORD_REF_PATTERN.test(value.trim());
}

export function validateExternalSecretReference(
  draft: ExternalSecretReference,
  providers: readonly ExternalSecretProviderConfig[]
): string | null {
  if (!secretNameSchema.safeParse(draft.name).success) {
    return "Secret name must be an uppercase env-style identifier (e.g. GITHUB_TOKEN).";
  }
  const provider = providers.find((entry) => entry.id === draft.providerId);
  if (!provider) return "Choose an external secret provider.";
  const ref = draft.reference.trim();
  if (!ref) return "Enter a secret reference.";
  if (provider.kind === "onepassword" && !isOnePasswordReference(ref)) {
    return "1Password references must follow op://Vault/Item/field format.";
  }
  if (provider.kind === "env" && !/^[A-Za-z_][A-Za-z0-9_]*$/.test(ref)) {
    return "Environment variable names must start with a letter or underscore and contain only letters, digits, and underscores.";
  }
  return null;
}

export function parseExternalSecretsSettings(raw: unknown): ExternalSecretsSettings {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return DEFAULT_EXTERNAL_SECRETS_SETTINGS;
  }
  const candidate = raw as Partial<ExternalSecretsSettings>;
  const providers: ExternalSecretProviderConfig[] = [];
  const seenProviders = new Set<string>();
  if (Array.isArray(candidate.providers)) {
    for (const entry of candidate.providers) {
      const parsed = providerSchema.safeParse(entry);
      if (!parsed.success || seenProviders.has(parsed.data.id)) continue;
      seenProviders.add(parsed.data.id);
      providers.push({
        id: parsed.data.id,
        kind: parsed.data.kind,
        label: parsed.data.label,
        enabled: parsed.data.enabled,
        ...(parsed.data.vault ? { vault: parsed.data.vault } : {}),
        ...(parsed.data.executablePath ? { executablePath: parsed.data.executablePath } : {})
      });
    }
  }
  const references: ExternalSecretReference[] = [];
  const seenRefs = new Set<string>();
  if (Array.isArray(candidate.references)) {
    for (const entry of candidate.references) {
      const parsed = referenceSchema.safeParse(entry);
      if (!parsed.success || !seenProviders.has(parsed.data.providerId)) continue;
      const key = `${parsed.data.name}:${parsed.data.projectId ?? ""}`;
      if (seenRefs.has(key)) continue;
      seenRefs.add(key);
      references.push({
        name: parsed.data.name,
        purpose: parsed.data.purpose,
        providerId: parsed.data.providerId,
        reference: parsed.data.reference,
        projectId: parsed.data.projectId
      });
    }
  }
  return { providers, references };
}
