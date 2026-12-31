import type { AppState, ProjectSummary, SshConnectionTargetPayload } from "@shared/appTypes";
import type { WorkspaceTarget } from "../types/internal.types";
import type { VerifiedRemoteDirectory } from "../types/remoteSsh.types";

export interface WorkspaceNavigationDeps {
  getSnapshot: () => AppState;
  updateState: (updater: (state: AppState) => AppState) => void;
  refreshProjectState: () => Promise<AppState>;
  openProject: (projectTarget: WorkspaceTarget) => Promise<AppState>;
  getProjectTarget: (project: ProjectSummary) => WorkspaceTarget;
  loadIndexedProjects: () => Promise<ProjectSummary[]>;
  resolveAndVerifyRemoteDirectory: (payload: SshConnectionTargetPayload) => Promise<VerifiedRemoteDirectory>;
}

export interface WorkspaceNavigationHelpers {
  selectProject: (projectRoot: string) => Promise<AppState>;
  focusWorkspace: (projectId: string) => Promise<AppState>;
  openDirectSshProject: (payload: {
    host: string;
    user?: string;
    port?: number | null;
    remotePath: string;
    alias?: string;
  }) => Promise<AppState>;
  resolveProjectTarget: (projectRoot: string) => Promise<WorkspaceTarget>;
  resolveProjectTargetById: (projectId: string) => Promise<WorkspaceTarget>;
  resolveProjectSummaryById: (projectId: string) => Promise<ProjectSummary>;
}
