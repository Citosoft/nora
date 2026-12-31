import type { AppState, ProjectSummary, WorktreeBaseOptions, WorktreeRecord } from "@shared/appTypes";
import type { createWorktreeHelpers } from "@main/orchestrator/worktrees";

export interface CreateWorkspaceWorktreeDeps {
  worktrees: Pick<ReturnType<typeof createWorktreeHelpers>, "createInitialSessionState" | "planManagedWorktree" | "createWorktree" | "upsertSession" | "upsertWorktree" | "upsertWorkspaceSummary">;
  getSnapshot(): AppState;
  validateBranch(project: ProjectSummary, branch: string): Promise<void>;
  updateState(update: (state: AppState) => AppState): void;
  /** Saves one worktree of a project that is not open, whose summary lacks the UI selections a session save needs. */
  persistBackgroundWorktree(worktree: WorktreeRecord): Promise<void>;
  persistWorkspaceState(state: AppState): Promise<void>;
  refreshProjectState(): Promise<AppState>;
}

export interface ListWorkspaceWorktreeBasesDeps {
  getSnapshot(): AppState;
  listBaseOptions(project: ProjectSummary): Promise<WorktreeBaseOptions>;
}
