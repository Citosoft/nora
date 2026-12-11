import { z } from "zod";
import { PROVIDER_KINDS } from "@shared/providers/providerKinds";
import type { ProviderProfileConfig } from "@shared/types/providers/providerInstances.types";

export const PERSONAL_PROFILE_ID = "local";
export const PERSONAL_PROFILE_LABEL = "Personal";

const PROFILE_ID_PATTERN = /^[a-z0-9][a-z0-9_-]{0,31}$/;
const RESERVED_PROFILE_IDS = new Set([PERSONAL_PROFILE_ID, "default"]);

const envRecordSchema = z.record(z.string().min(1), z.string());

export const providerProfileSchema = z.object({
  id: z.string().trim().regex(PROFILE_ID_PATTERN),
  label: z.string().trim().min(1).max(80),
  providers: z.array(z.enum(PROVIDER_KINDS)).default([]),
  env: envRecordSchema.default({}),
  secretEnv: envRecordSchema.optional()
});

export function slugifyProviderProfileId(label: string): string {
  const slug = label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
  if (!slug || RESERVED_PROFILE_IDS.has(slug)) return "custom";
  return slug;
}

export function validateProviderProfile(
  draft: ProviderProfileConfig,
  existing: readonly ProviderProfileConfig[],
  editingId?: string
): string | null {
  const id = draft.id.trim().toLowerCase();
  if (!PROFILE_ID_PATTERN.test(id)) {
    return "Profile ID must start with a letter or digit and use only lowercase letters, digits, hyphens, or underscores.";
  }
  if (RESERVED_PROFILE_IDS.has(id)) {
    return `Profile ID "${id}" is reserved for the built-in ${PERSONAL_PROFILE_LABEL} profile.`;
  }
  if (!draft.label.trim()) {
    return "Enter a display name for this profile.";
  }
  const collision = existing.some((entry) => entry.id === id && entry.id !== editingId);
  if (collision) {
    return `A profile with ID "${id}" already exists.`;
  }
  return null;
}

export function parseProviderProfiles(raw: unknown): ProviderProfileConfig[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: ProviderProfileConfig[] = [];
  for (const item of raw) {
    const parsed = providerProfileSchema.safeParse(item);
    if (!parsed.success) continue;
    const data = parsed.data;
    if (RESERVED_PROFILE_IDS.has(data.id) || seen.has(data.id)) continue;
    seen.add(data.id);
    result.push({
      id: data.id,
      label: data.label,
      providers: [...new Set(data.providers)],
      env: data.env,
      ...(data.secretEnv && Object.keys(data.secretEnv).length ? { secretEnv: data.secretEnv } : {})
    });
  }
  return result;
}

/** Formats an instanceId into a clean display label when profile config isn't loaded (`"local"` -> `"Personal"`, `"client-a"` -> `"Client A"`). */
export function formatProfileLabel(instanceId: string): string {
  if (instanceId === PERSONAL_PROFILE_ID) return PERSONAL_PROFILE_LABEL;
  return instanceId
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => part[0] ? part[0].toUpperCase() + part.slice(1) : part)
    .join(" ");
}

/** Resolves a human-readable profile name for any instanceId (`"local"` -> `"Personal"`, else configured label or formatted id). */
export function providerProfileDisplayLabel(instanceId: string, profiles: readonly ProviderProfileConfig[]): string {
  if (instanceId === PERSONAL_PROFILE_ID) return PERSONAL_PROFILE_LABEL;
  const match = profiles.find((entry) => entry.id === instanceId);
  return match?.label || formatProfileLabel(instanceId);
}

/** Parses KEY=VALUE lines (ignoring blank lines and # comments) into an env map. */
export function parseEnvLines(text: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    const value = line.slice(eq + 1).trim();
    if (key) result[key] = value;
  }
  return result;
}

export function formatEnvLines(env: Readonly<Record<string, string>> | undefined): string {
  if (!env) return "";
  return Object.entries(env)
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");
}

/**
 * Finds the matching provider entry for a `(kind, instanceId)` pair.
 * Legacy/shared bot definitions may omit `instanceId` or set it to `kind` (e.g. `"claude"`) to refer to the default local instance.
 */
export function matchProviderInstance<T extends { kind: string; instanceId: string }>(
  providers: readonly T[],
  kind: string,
  instanceId?: string | null
): T | null {
  if (!kind) return null;
  if (instanceId) {
    const exact = providers.find((entry) => entry.kind === kind && entry.instanceId === instanceId);
    if (exact) return exact;
    if (instanceId !== kind) return null;
  }
  return providers.find((entry) => entry.kind === kind && entry.instanceId === PERSONAL_PROFILE_ID)
    ?? providers.find((entry) => entry.kind === kind)
    ?? null;
}
