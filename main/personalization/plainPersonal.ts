import { lstat, realpath } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { getPersonalWorkspaceDir } from "@main/noraPaths";
import { isNodeError } from "@main/nodeErrors";

async function exists(path: string) {
  try { await lstat(path); return true; }
  catch (error) {
    if (isNodeError(error) && error.code === "ENOENT") return false;
    throw error;
  }
}

/** Running even a Git probe on a fresh Mac can prompt for developer tools.
 * Only bypass Git for Nora's own folder, and never inside a checkout or bare repository. */
export async function isPlainPersonal(path: string): Promise<boolean> {
  const personal = getPersonalWorkspaceDir();
  if (basename(path) !== basename(personal)) return false;
  const root = await realpath(path);
  if (root !== await realpath(personal).catch(() => null)) return false;
  for (let dir = root; ; dir = dirname(dir)) {
    if (await exists(join(dir, ".git")) || (await exists(join(dir, "HEAD")) && await exists(join(dir, "objects")))) return false;
    if (dirname(dir) === dir) return true;
  }
}
