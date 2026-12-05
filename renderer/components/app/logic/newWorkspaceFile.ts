import { buildChildPath, getParentDirectoryPath } from "@/components/app/logic/fileTreePanelUtils";
import type { NewWorkspaceFilePathInput, NewWorkspaceFilePathResult } from "@/components/app/types/newWorkspaceFile.types";

/** Trims a typed folder to a workspace-relative path without leading, trailing or repeated separators. */
export function normalizeNewFileFolder(folder: string): string {
  return folder.replace(/\\/g, "/").split("/").map((part) => part.trim()).filter((part) => part && part !== ".").join("/");
}

/** The folder a new file is offered in by default: the open file's folder, or the project root. */
export function suggestNewFileFolder(activePath: string | null): string {
  return activePath ? getParentDirectoryPath(activePath.replace(/\\/g, "/")) : "";
}

/**
 * Validates the folder and name for a new file. Writing a file replaces any file at that path,
 * so an existing file or folder of the same name is rejected rather than overwritten.
 */
export function resolveNewWorkspaceFilePath(input: NewWorkspaceFilePathInput): NewWorkspaceFilePathResult {
  const name = input.name.trim();
  if (!name) return { ok: false, message: "Enter a file name." };
  if (/[\\/]/.test(name)) return { ok: false, message: "File names can’t contain slashes. Put folders in the Folder field." };
  if (name === "." || name === "..") return { ok: false, message: "Choose a different file name." };
  const folder = normalizeNewFileFolder(input.folder);
  if (folder.split("/").includes("..")) return { ok: false, message: "The folder must be inside this workspace." };
  if (input.existingFilePaths.includes(folder)) return { ok: false, message: `“${folder}” is a file, not a folder.` };
  const path = buildChildPath(folder, name);
  if (input.existingFilePaths.includes(path) || input.existingDirectoryPaths.includes(path)) {
    return { ok: false, message: `“${path}” already exists.` };
  }
  return { ok: true, path };
}
