import type { LoopRun } from "@shared/appTypes";
import type { LoopRunner } from "./loopRunner.types";

/** Placement in the workflow’s registered workspace, independent of window focus. */
export type LoopRunPlacement = "worktree" | "project-folder" | "unavailable";

export interface LoopLaunchPort {
  runner: Pick<LoopRunner, "startRun">;
  runPlacement(projectId: string): LoopRunPlacement;
}

export interface LoopLaunchRequest {
  triggerInput?: import("@shared/types/loop.types").WorkflowInput;
  projectId: string;
  /** Identifies an unavailable workspace in launch errors. */
  projectName: string;
  definitionId: string;
  objective: string;
  taskPath: string | null;
  /** Seeds the run's branch name in a Git project; the runner makes it unique per run. */
  branchSeed: string;
}

export type { LoopRun };
