import type { NativeWorkspace } from "@shared/types/personalization/workspaces.types";

/** Whether a search in the workspace switcher finds a workspace, by its name or folder. */
export function matchesWorkspace(query: string, name: string, path: string): boolean {
  return `${name} ${path}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
}

export function matchingWorkspaces(workspaces: readonly NativeWorkspace[], query: string): NativeWorkspace[] {
  return workspaces.filter((entry) => matchesWorkspace(query, entry.name, entry.workspace.path ?? ""));
}
