import type {
  ObsidianSettings,
  ObsidianVaultConfig,
  ObsidianWorkspaceBinding
} from "@shared/types/obsidian/settings.types";
import type { ResolvedObsidianWorkspaceTarget } from "@shared/types/obsidian/obsidian.types";

export const DEFAULT_OBSIDIAN_SETTINGS: ObsidianSettings = {
  enabled: false,
  vaults: [],
  defaultVaultId: null,
  workspaceBindings: {},
  promptedWorkspaceIds: []
};

export const MAX_PINNED_NOTES_PER_WORKSPACE = 10;

/**
 * Normalizes a vault-relative POSIX path (trimming whitespace, collapsing backslashes,
 * stripping leading/trailing slashes). Returns null for empty or unsafe paths.
 */
export function normalizeVaultRelativePath(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const normalized = raw
    .trim()
    .replace(/\\/g, "/")
    .replace(/^\/+|\/+$/g, "")
    .replace(/\/{2,}/g, "/");
  if (!normalized) return null;
  const segments = normalized.split("/");
  if (segments.some((segment) => segment === "" || segment === "." || segment === ".." || segment === ".obsidian")) {
    return null;
  }
  return normalized;
}

function parseVaultConfig(entry: unknown): ObsidianVaultConfig | null {
  if (!entry || typeof entry !== "object" || Array.isArray(entry)) return null;
  const candidate = entry as Partial<ObsidianVaultConfig>;
  const id = typeof candidate.id === "string" ? candidate.id.trim() : "";
  const vaultPath = typeof candidate.path === "string" ? candidate.path.trim() : "";
  if (!id || !vaultPath) return null;
  const fallbackName = vaultPath.split(/[\\/]/).filter(Boolean).pop() ?? "Vault";
  const name = typeof candidate.name === "string" && candidate.name.trim().length > 0
    ? candidate.name.trim()
    : fallbackName;
  return { id, name, path: vaultPath };
}

function parseWorkspaceBinding(entry: unknown, validVaultIds: ReadonlySet<string>): ObsidianWorkspaceBinding | null {
  if (!entry || typeof entry !== "object" || Array.isArray(entry)) return null;
  const candidate = entry as Partial<ObsidianWorkspaceBinding>;
  const rawVaultId = typeof candidate.vaultId === "string" ? candidate.vaultId.trim() : "";
  const vaultId = rawVaultId && validVaultIds.has(rawVaultId) ? rawVaultId : null;
  const folder = normalizeVaultRelativePath(candidate.folder);
  const pinnedRaw = Array.isArray(candidate.pinnedNotes) ? candidate.pinnedNotes : [];
  const seenPinned = new Set<string>();
  const pinnedNotes: string[] = [];
  for (const item of pinnedRaw) {
    const normalized = normalizeVaultRelativePath(item);
    if (!normalized || seenPinned.has(normalized)) continue;
    seenPinned.add(normalized);
    pinnedNotes.push(normalized);
    if (pinnedNotes.length >= MAX_PINNED_NOTES_PER_WORKSPACE) break;
  }
  if (!vaultId && !folder && pinnedNotes.length === 0) return null;
  return { vaultId, folder, pinnedNotes };
}

export function parseObsidianSettings(input: unknown): ObsidianSettings {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return DEFAULT_OBSIDIAN_SETTINGS;
  }
  const candidate = input as Partial<ObsidianSettings>;
  const rawVaults = Array.isArray(candidate.vaults) ? candidate.vaults : [];
  const seenIds = new Set<string>();
  const seenPaths = new Set<string>();
  const vaults: ObsidianVaultConfig[] = [];
  for (const raw of rawVaults) {
    const parsed = parseVaultConfig(raw);
    if (!parsed || seenIds.has(parsed.id) || seenPaths.has(parsed.path)) continue;
    seenIds.add(parsed.id);
    seenPaths.add(parsed.path);
    vaults.push(parsed);
  }

  const rawDefault = typeof candidate.defaultVaultId === "string" ? candidate.defaultVaultId.trim() : "";
  const defaultVaultId = rawDefault && seenIds.has(rawDefault)
    ? rawDefault
    : (vaults[0]?.id ?? null);

  const workspaceBindings: Record<string, ObsidianWorkspaceBinding> = {};
  if (candidate.workspaceBindings && typeof candidate.workspaceBindings === "object" && !Array.isArray(candidate.workspaceBindings)) {
    for (const [projectId, rawBinding] of Object.entries(candidate.workspaceBindings)) {
      const trimmedProjectId = projectId.trim();
      if (!trimmedProjectId) continue;
      const binding = parseWorkspaceBinding(rawBinding, seenIds);
      if (binding) {
        workspaceBindings[trimmedProjectId] = binding;
      }
    }
  }

  const promptedWorkspaceIds: string[] = [];
  if (Array.isArray(candidate.promptedWorkspaceIds)) {
    const seenPrompted = new Set<string>();
    for (const rawId of candidate.promptedWorkspaceIds) {
      const id = typeof rawId === "string" ? rawId.trim() : "";
      if (!id || seenPrompted.has(id)) continue;
      seenPrompted.add(id);
      promptedWorkspaceIds.push(id);
    }
  }

  return {
    enabled: candidate.enabled === true,
    vaults,
    defaultVaultId,
    workspaceBindings,
    promptedWorkspaceIds
  };
}

/**
 * Resolves the effective vault, optional subfolder, and optional pinned notes for a workspace.
 * Returns null if Obsidian is disabled or no vault is available.
 */
export function resolveObsidianWorkspaceTarget(
  settings: ObsidianSettings,
  projectId: string | null | undefined
): ResolvedObsidianWorkspaceTarget | null {
  if (!settings.enabled || settings.vaults.length === 0) return null;
  const binding = projectId ? settings.workspaceBindings[projectId] : undefined;
  const targetVaultId = binding?.vaultId ?? settings.defaultVaultId ?? settings.vaults[0]?.id ?? null;
  if (!targetVaultId) return null;
  const vault = settings.vaults.find((item) => item.id === targetVaultId) ?? settings.vaults[0];
  if (!vault) return null;
  return {
    vaultId: vault.id,
    vaultName: vault.name,
    vaultPath: vault.path,
    folder: binding?.folder ?? null,
    pinnedNotes: binding?.pinnedNotes ?? []
  };
}

/** Builds an `obsidian://open` deep link for a note inside a vault. */
export function buildObsidianUri(vaultName: string, relativeNotePath: string): string {
  const withoutExt = relativeNotePath.replace(/\.md$/i, "");
  return `obsidian://open?vault=${encodeURIComponent(vaultName)}&file=${encodeURIComponent(withoutExt)}`;
}
