import type { AppState } from "@shared/appTypes";
import { isGitProject } from "@shared/projectVersionControl";
import { projectWorkspace } from "@main/orchestrator/projectWorkspace";
import { DEFAULT_LOOP_WORKTREE_BRANCH_PREFIX } from "@shared/loopWorktree";
import type { LoopLaunchPort, LoopLaunchRequest, LoopRunPlacement, LoopRun } from "@main/types/loopLaunch.types";

export function workflowRunPlacement(state: AppState, projectId: string): LoopRunPlacement {
  const project = projectWorkspace(state, projectId)?.project;
  if (!project || project.location?.kind === "ssh") return "unavailable";
  return isGitProject(project) ? "worktree" : "project-folder";
}

/**
 * Starts a workflow run without a window gesture, the way Nora's tools and automatic triggers do: in a new worktree for a
 * Git project, in the project folder otherwise. Throws a user-meaningful error when the run cannot start.
 */
export async function launchWorkflowRun(port: LoopLaunchPort, request: LoopLaunchRequest): Promise<LoopRun> {
  const placement = port.runPlacement(request.projectId);
  if (placement === "unavailable") {
    throw new Error(`Workspace ${request.projectName} is unavailable. Workflows require a registered local or mounted workspace.`);
  }
  const run = await port.runner.startRun({
    ...(request.triggerInput ? { triggerInput: request.triggerInput } : {}),
    projectId: request.projectId, definitionId: request.definitionId, objective: request.objective, taskPath: request.taskPath,
    target: placement === "worktree" ? { kind: "new" } : { kind: "root" },
    // Main slugifies the branch name and the runner makes it unique per run.
    worktreeBranch: placement === "worktree" ? { prefix: DEFAULT_LOOP_WORKTREE_BRANCH_PREFIX, name: request.branchSeed } : null
  });
  // The runner records preparation failures on a paused run rather than throwing; report them as the failure they are.
  if (run.status === "paused" && !run.startedAt) throw new Error(`The workflow run could not start: ${run.stopReason ?? "unknown error"} (run id ${run.id}).`);
  return run;
}
