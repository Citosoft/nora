import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { getNoraRoot } from "@main/noraPaths";

export interface ResolveCuaBinaryOptions {
  configuredPath?: string | null;
  resourcesPath?: string | null;
  managedInstallDir?: string | null;
  envPath?: string | null;
  platform?: NodeJS.Platform;
  homeDir?: string;
  existsSync?: (candidate: string) => boolean;
}

export function getManagedCuaDriverDir(): string {
  return path.join(getNoraRoot(), "tools", "cua-driver");
}

function binaryNameFor(platform: NodeJS.Platform): string {
  return platform === "win32" ? "cua-driver.exe" : "cua-driver";
}

function isExecutableFile(candidate: string, exists: (p: string) => boolean): boolean {
  try {
    return exists(candidate);
  } catch {
    return false;
  }
}

/**
 * Resolves the `cua-driver` executable across:
 * 1. Explicit user setting override
 * 2. Packaged Electron resources (`process.resourcesPath/cua-driver/cua-driver`)
 * 3. Standard PATH and common user/package-manager install directories
 */
export function resolveCuaDriverBinary(options: ResolveCuaBinaryOptions = {}): string | null {
  const platform = options.platform ?? process.platform;
  const homeDir = options.homeDir ?? os.homedir();
  const exists = options.existsSync ?? ((candidate: string) => {
    const stat = fs.statSync(candidate);
    return stat.isFile();
  });
  const binName = binaryNameFor(platform);
  const candidates: string[] = [];

  if (options.configuredPath?.trim()) {
    candidates.push(options.configuredPath.trim());
  }

  const resourcesPath = options.resourcesPath ?? (typeof process.resourcesPath === "string" ? process.resourcesPath : null);
  if (resourcesPath) {
    candidates.push(path.join(resourcesPath, "cua-driver", binName));
  }

  const managedDir = options.managedInstallDir === undefined ? getManagedCuaDriverDir() : options.managedInstallDir;
  if (managedDir) {
    candidates.push(path.join(managedDir, binName));
  }

  const envPath = options.envPath ?? process.env.PATH ?? "";
  for (const dir of envPath.split(path.delimiter)) {
    const trimmed = dir.trim();
    if (trimmed) candidates.push(path.join(trimmed, binName));
  }

  if (platform === "darwin") {
    candidates.push(
      path.join(homeDir, ".local", "bin", binName),
      path.join(homeDir, ".cargo", "bin", binName),
      path.join("/opt/homebrew/bin", binName),
      path.join("/usr/local/bin", binName)
    );
  } else if (platform === "linux") {
    candidates.push(
      path.join(homeDir, ".local", "bin", binName),
      path.join(homeDir, ".cargo", "bin", binName),
      path.join("/usr/local/bin", binName)
    );
  } else if (platform === "win32") {
    candidates.push(
      path.join(homeDir, ".cargo", "bin", binName),
      path.join(homeDir, "AppData", "Local", "cua-driver", binName)
    );
  }

  const seen = new Set<string>();
  for (const candidate of candidates) {
    if (seen.has(candidate)) continue;
    seen.add(candidate);
    if (isExecutableFile(candidate, exists)) {
      return candidate;
    }
  }

  return null;
}
