import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { DiscoveredObsidianVault } from "@shared/types/obsidian/obsidian.types";

interface ObsidianConfigVaultEntry {
  path?: unknown;
  ts?: unknown;
  open?: unknown;
}

interface ObsidianConfigFile {
  vaults?: unknown;
}

/**
 * Returns the platform-standard location of Obsidian's `obsidian.json` registry file.
 */
export function obsidianConfigFilePath(
  platform: NodeJS.Platform = process.platform,
  homeDir: string = os.homedir(),
  env: NodeJS.ProcessEnv = process.env
): string {
  if (platform === "darwin") {
    return path.join(homeDir, "Library", "Application Support", "obsidian", "obsidian.json");
  }
  if (platform === "win32") {
    const appData = env.APPDATA && env.APPDATA.trim().length > 0
      ? env.APPDATA
      : path.join(homeDir, "AppData", "Roaming");
    return path.join(appData, "obsidian", "obsidian.json");
  }
  const xdgConfig = env.XDG_CONFIG_HOME && env.XDG_CONFIG_HOME.trim().length > 0
    ? env.XDG_CONFIG_HOME
    : path.join(homeDir, ".config");
  return path.join(xdgConfig, "obsidian", "obsidian.json");
}

async function directoryExists(targetPath: string): Promise<boolean> {
  try {
    const stats = await fs.stat(targetPath);
    return stats.isDirectory();
  } catch {
    return false;
  }
}

/**
 * Discovers local Obsidian vaults from Obsidian's own `obsidian.json` file.
 * Returns an empty list if Obsidian is not installed or the config cannot be parsed.
 */
export async function discoverObsidianVaults(configPath: string = obsidianConfigFilePath()): Promise<DiscoveredObsidianVault[]> {
  let raw: string;
  try {
    raw = await fs.readFile(configPath, "utf8");
  } catch {
    return [];
  }

  let parsed: ObsidianConfigFile;
  try {
    const json: unknown = JSON.parse(raw);
    if (!json || typeof json !== "object" || Array.isArray(json)) return [];
    parsed = json as ObsidianConfigFile;
  } catch {
    return [];
  }

  if (!parsed.vaults || typeof parsed.vaults !== "object" || Array.isArray(parsed.vaults)) {
    return [];
  }

  const entries = Object.entries(parsed.vaults as Record<string, unknown>);
  const discovered: DiscoveredObsidianVault[] = [];
  const seenPaths = new Set<string>();

  for (const [id, rawEntry] of entries) {
    if (!rawEntry || typeof rawEntry !== "object" || Array.isArray(rawEntry)) continue;
    const entry = rawEntry as ObsidianConfigVaultEntry;
    const vaultPath = typeof entry.path === "string" ? entry.path.trim() : "";
    if (!vaultPath || seenPaths.has(vaultPath)) continue;
    seenPaths.add(vaultPath);
    const exists = await directoryExists(vaultPath);
    const name = path.basename(vaultPath) || id;
    discovered.push({
      id,
      name,
      path: vaultPath,
      ...(entry.open === true ? { open: true } : {}),
      exists
    });
  }

  discovered.sort((left, right) => {
    if (left.exists !== right.exists) return left.exists ? -1 : 1;
    if (Boolean(left.open) !== Boolean(right.open)) return left.open ? -1 : 1;
    return left.name.localeCompare(right.name);
  });

  return discovered;
}
