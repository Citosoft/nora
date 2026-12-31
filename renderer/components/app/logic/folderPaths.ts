import type { FolderBreadcrumb } from "@/components/app/types/folderBrowser.types";

/** Each folder on the way to an absolute path, in the style of the computer it is on: `/home/me`, `C:\Users\me` or `\\server\share`. */
export function folderBreadcrumbs(path: string): FolderBreadcrumb[] {
  const windowsRoot = /^(?:[a-zA-Z]:[\\/]?|\\\\[^\\]+\\[^\\]+\\?)/.exec(path)?.[0];
  const separator = windowsRoot ? "\\" : "/";
  const root = windowsRoot ? `${windowsRoot.replace(/[\\/]$/, "")}\\` : "/";
  const names = path.slice(windowsRoot?.length ?? 0).split(windowsRoot ? /[\\/]/ : "/").filter(Boolean);
  return [{ label: windowsRoot ? root.slice(0, -1) : root, path: root },
    ...names.map((label, index) => ({ label, path: root + names.slice(0, index + 1).join(separator) }))];
}
