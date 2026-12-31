import type { AppState, WorkspaceScriptLauncher, WorktreeTarget } from "@shared/appTypes";
import type { WorkspaceRef } from "@shared/types/conversation/contracts.types";
import type { ThreadRunTarget } from "@/components/app/types/thread-workspace/runTarget.types";

/** Long-running dev servers, in the order a thread's Run action prefers them. */
const RUN_SCRIPT_NAMES = ["dev", "start"] as const;


function pickRunScript(scripts: readonly WorkspaceScriptLauncher[]): WorkspaceScriptLauncher | null {
  for (const name of RUN_SCRIPT_NAMES) {
    const script = scripts.find((entry) => entry.scriptName === name);
    if (script) return script;
  }
  return null;
}

/**
 * Resolves what a thread's Run action launches: the checkout's own dev script, executed in the checkout the thread works in
 * (the primary checkout, or the worktree registered at the thread's path). Null when the thread has no matching checkout
 * record or the checkout has no dev script.
 */
export function resolveThreadRunTarget(
  snapshot: Pick<AppState, "workspaces" | "project" | "projectScripts">,
  workspace: Pick<WorkspaceRef, "projectId" | "path">
): ThreadRunTarget | null {
  const summary = snapshot.workspaces.find((entry) => entry.project.id === workspace.projectId);
  if (!summary) return null;
  const isRoot = workspace.path === summary.project.rootPath;
  const worktree = summary.worktrees.find((entry) => entry.path === workspace.path);
  const target: WorktreeTarget | null = isRoot ? { kind: "root" } : worktree ? { kind: "existing", worktreeId: worktree.id } : null;
  if (!target) return null;
  const rootScripts = snapshot.project?.id === workspace.projectId ? snapshot.projectScripts : [];
  const script = pickRunScript(worktree?.scripts.length ? worktree.scripts : rootScripts);
  return script ? { projectId: workspace.projectId, script, target } : null;
}
