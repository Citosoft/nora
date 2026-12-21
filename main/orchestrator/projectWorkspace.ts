import type { AppState, WorkspaceSummary } from "@shared/appTypes";

/** The active project's live lists can be newer than its sidebar summary. */
export function projectWorkspace(state: AppState, projectId: string): WorkspaceSummary | undefined {
  const { project, sessions, worktrees, agents, terminals } = state;
  return project?.id === projectId
    ? { project, sessions, worktrees, agents, terminals }
    : state.workspaces.find((workspace) => workspace.project.id === projectId);
}
