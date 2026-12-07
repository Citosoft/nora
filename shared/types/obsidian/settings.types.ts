/** A local Obsidian vault registered in Nora settings. */
export interface ObsidianVaultConfig {
  /** Stable local identifier (e.g. from obsidian.json or generated UUID). */
  id: string;
  /** Display name (typically the vault folder basename). */
  name: string;
  /** Absolute filesystem path to the vault root directory. */
  path: string;
}

/** Per-workspace binding telling Nora which vault, optional subfolder, and optional pinned notes belong to a project. */
export interface ObsidianWorkspaceBinding {
  /** Connected vault id; null or omitted inherits `defaultVaultId`. */
  vaultId: string | null;
  /** Optional relative subfolder inside the vault (e.g. "Projects/nora-oss"). */
  folder: string | null;
  /** Optional relative note paths inside the vault to auto-inject into new thread context. */
  pinnedNotes: string[];
}

/** Global Obsidian integration settings stored in AppSettings. */
export interface ObsidianSettings {
  enabled: boolean;
  vaults: ObsidianVaultConfig[];
  defaultVaultId: string | null;
  /** Workspace bindings keyed by workspace `projectId`. */
  workspaceBindings: Record<string, ObsidianWorkspaceBinding>;
  /** Workspace ids that have already completed or dismissed the first-open Obsidian setup prompt. */
  promptedWorkspaceIds: string[];
}
