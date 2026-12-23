import { isGitProject } from "@shared/projectVersionControl";
import type { WorkspaceRef } from "@shared/types/conversation/contracts.types";
import type { NoraWorkerWorkspaces } from "@main/types/nora-tools/workerWorkspaces.types";
import type { StartWorkerToolInput } from "@main/types/nora-tools/noraTools.types";

/** Git writers get their own checkout by default; readers and non-Git work share the folder they work in. */
export async function workerWorkspace(input: StartWorkerToolInput, base: WorkspaceRef, workspaces: NoraWorkerWorkspaces | undefined): Promise<WorkspaceRef> {
  const { access } = base;
  const isolation = input.isolation ?? (access === "write" && isGitProject(base) ? "worktree" : "shared");
  if (isolation === "shared") return base;
  if (access !== "write") throw new Error("Read-only workers share the workspace's existing checkout. Use isolation shared with read access.");
  if (!isGitProject(base)) throw new Error("This workspace is not a Git repository. Use read access, or isolation shared.");
  if (!workspaces) throw new Error("Worker worktrees are unavailable here. Use read access, or isolation shared.");
  const isolated = await workspaces.isolate(base, input.title);
  if (isolated.environmentId !== base.environmentId || isolated.projectId !== base.projectId
    || isolated.checkoutId === base.checkoutId || isolated.path === base.path || isolated.access !== "write") {
    throw new Error("The worker worktree did not resolve to a separate writable checkout in this workspace.");
  }
  return isolated;
}
