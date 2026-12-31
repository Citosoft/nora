import type { WorkspaceTarget } from "../types/internal.types";
import type {
  WorkspaceNavigationDeps,
  WorkspaceNavigationHelpers
} from "../types/orchestratorWorkspaceNavigation.types";

export function createWorkspaceNavigationHelpers(deps: WorkspaceNavigationDeps): WorkspaceNavigationHelpers {
  async function resolveProjectTarget(projectRoot: string): Promise<WorkspaceTarget> {
    const currentProject = deps.getSnapshot().project;
    if (currentProject?.rootPath === projectRoot) {
      return deps.getProjectTarget(currentProject);
    }

    const summaryProject = deps.getSnapshot().workspaces.find((workspace) => workspace.project.rootPath === projectRoot)?.project;
    if (summaryProject) {
      return deps.getProjectTarget(summaryProject);
    }

    const indexedProjects = await deps.loadIndexedProjects();
    const indexedProject = indexedProjects.find((project) => project.rootPath === projectRoot) || null;
    if (indexedProject) {
      return deps.getProjectTarget(indexedProject);
    }

    const target: WorkspaceTarget = {
      path: projectRoot,
      location: { kind: "local" }
    };
    return target;
  }

  async function resolveProjectSummaryById(projectId: string) {
    const currentProject = deps.getSnapshot().project;
    if (currentProject?.id === projectId) {
      return currentProject;
    }

    const summaryProject = deps.getSnapshot().workspaces.find((workspace) => workspace.project.id === projectId)?.project;
    if (summaryProject) {
      return summaryProject;
    }

    const indexedProjects = await deps.loadIndexedProjects();
    const indexedProject = indexedProjects.find((project) => project.id === projectId) || null;
    if (indexedProject) {
      return indexedProject;
    }

    throw new Error("Workspace could not be found.");
  }

  async function resolveProjectTargetById(projectId: string) {
    return deps.getProjectTarget(await resolveProjectSummaryById(projectId));
  }

  async function selectProject(projectRoot: string) {
    return deps.openProject(await resolveProjectTarget(projectRoot));
  }

  async function focusWorkspace(projectId: string) {
    const state = deps.getSnapshot();
    if (state.project?.id === projectId) {
      deps.updateState((currentState) => ({
        ...currentState,
        screen: "workspace",
        errorMessage: null
      }));
      return deps.refreshProjectState();
    }

    return deps.openProject(await resolveProjectTargetById(projectId));
  }

  async function openDirectSshProject(payload: {
    host: string;
    user?: string;
    port?: number | null;
    remotePath: string;
    alias?: string;
  }) {
    const verified = await deps.resolveAndVerifyRemoteDirectory({
      host: payload.host,
      user: payload.user,
      port: payload.port ?? null,
      remotePath: payload.remotePath,
      alias: payload.alias
    });

    return deps.openProject({
      path: verified.resolvedPath,
      location: {
        kind: "ssh",
        host: verified.host,
        user: verified.user,
        port: verified.port,
        remotePath: verified.resolvedPath,
        alias: verified.alias
      }
    });
  }

  return {
    selectProject,
    focusWorkspace,
    openDirectSshProject,
    resolveProjectTarget,
    resolveProjectTargetById,
    resolveProjectSummaryById
  };
}
