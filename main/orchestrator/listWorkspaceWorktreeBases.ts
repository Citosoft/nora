import { parseWorktreeBaseProjectId } from "@shared/worktreeCreation";
import type { WorktreeBaseOptions } from "@shared/appTypes";
import type { ListWorkspaceWorktreeBasesDeps } from "@main/types/createWorkspaceWorktree.types";

/** Lists the branches a new worktree of the workspace can start from, for the active or any background workspace. */
export async function listWorkspaceWorktreeBases(projectId: unknown, deps: ListWorkspaceWorktreeBasesDeps): Promise<WorktreeBaseOptions> {
  const id = parseWorktreeBaseProjectId(projectId);
  const snapshot = deps.getSnapshot();
  const project = snapshot.project?.id === id ? snapshot.project : snapshot.workspaces.find((entry) => entry.project.id === id)?.project;
  if (!project) throw new Error("The selected workspace is no longer active. Reopen it and try again.");
  return deps.listBaseOptions(project);
}
