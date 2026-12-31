import type { Dirent } from "node:fs";
import { access, readdir, realpath, stat } from "node:fs/promises";
import path from "node:path";
import { isNodeError } from "@main/nodeErrors";
import type { FolderListing } from "@shared/types/remote-access/workspaces.types";
import { RuntimeFailure } from "../http/failure";

/** Enough for any folder someone would look through by hand. */
const MAX_ENTRIES = 2000;

const isRepository = (folder: string): Promise<boolean> => access(path.join(folder, ".git")).then(() => true, () => false);

/** A link counts as a folder when it leads to one, as it does in a file browser. */
async function isFolder(parent: string, entry: Dirent): Promise<boolean> {
  if (entry.isDirectory()) return true;
  return entry.isSymbolicLink() && stat(path.join(parent, entry.name)).then((target) => target.isDirectory(), () => false);
}

function expandHome(requested: string, homeDirectory: string): string {
  if (requested === "~") return homeDirectory;
  return /^~[\\/]/.test(requested) ? path.join(homeDirectory, requested.slice(2)) : requested;
}

/** The real path of an existing folder; rejects with a message for the user. */
export async function resolveFolder(requested: string, homeDirectory: string): Promise<string> {
  const expanded = expandHome(requested, homeDirectory);
  if (!path.isAbsolute(expanded)) throw new RuntimeFailure("invalid", "Enter a full folder path.");
  try {
    const folder = await realpath(expanded);
    if ((await stat(folder)).isDirectory()) return folder;
  } catch (error) { throw folderFailure(error, expanded); }
  throw new RuntimeFailure("invalid", `${expanded} is not a folder.`);
}

function folderFailure(error: unknown, folder: string): unknown {
  if (!isNodeError(error)) return error;
  if (error.code === "ENOENT" || error.code === "ENOTDIR") return new RuntimeFailure("not-found", `${folder} does not exist on this computer.`);
  if (error.code === "EACCES" || error.code === "EPERM") return new RuntimeFailure("forbidden", `Nora does not have permission to open ${folder}.`);
  return error;
}

/** Lists the folders inside one, never files. */
export async function browseFolders(requested: string, homeDirectory: string): Promise<FolderListing> {
  const currentPath = await resolveFolder(requested, homeDirectory);
  let children: Dirent[];
  try { children = await readdir(currentPath, { withFileTypes: true }); } catch (error) { throw folderFailure(error, currentPath); }
  const checked = await Promise.all(children.map(async (entry) => await isFolder(currentPath, entry) ? entry.name : null));
  const names = checked.filter((name): name is string => name !== null && name !== ".git").sort((a, b) => a.localeCompare(b)).slice(0, MAX_ENTRIES);
  const parent = path.dirname(currentPath);
  return {
    currentPath, parentPath: parent === currentPath ? null : parent, homeDirectory, isGitRepository: await isRepository(currentPath),
    entries: await Promise.all(names.map(async (name) => {
      const folder = path.join(currentPath, name);
      return { name, path: folder, isGitRepository: await isRepository(folder), isHidden: name.startsWith(".") };
    }))
  };
}
