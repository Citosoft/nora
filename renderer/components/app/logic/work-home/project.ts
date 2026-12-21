import type { NativeWorkspace } from "@shared/types/personalization/workspaces.types";
import type { WorkspaceSummary } from "@shared/types/session.types";

/** The project that backs a native workspace, matched by id and then by root folder, so workflows load for it. */
export function findWorkspaceProject(groups: readonly WorkspaceSummary[], workspace: NativeWorkspace): WorkspaceSummary | null {
  return groups.find((group) => group.project.id === workspace.id)
    ?? groups.find((group) => group.project.rootPath === workspace.workspace.path)
    ?? null;
}
