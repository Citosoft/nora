import { randomUUID } from "node:crypto";
import type { WorkspaceRuntimePorts, WorkspaceRuntimePortsDeps } from "@main/types/workspaceRuntimePorts.types";
import { createNoraTerminalStore } from "./noraTerminalStore";
import { createWorkerWorkspaces } from "./workerWorkspaces";
import { readyWorktreePaths } from "./worktreeCheckoutSync";

/** What the native runtime takes from the workspace services, the same on a desktop and a server. */
export function createWorkspaceRuntimePorts({ services, personalization }: WorkspaceRuntimePortsDeps): WorkspaceRuntimePorts {
  const { snapshot, workspace, session } = services;
  return {
    projects: () => {
      const state = snapshot.getSnapshot();
      return [...new Map([...(state.project ? [state.project] : []), ...state.workspaces.map((entry) => entry.project)].map((project) => [project.id, project])).values()];
    },
    projectCheckouts: (projectId) => readyWorktreePaths(snapshot.getSnapshot(), projectId),
    activateWorkspace: async (selectedPath) => { await workspace.selectProject(selectedPath); },
    workerWorkspaces: createWorkerWorkspaces({
      boot: () => personalization().state(), nextId: randomUUID,
      createWorktree: (payload) => session.createWorktree(payload),
      syncCheckouts: (projectId) => personalization().request({ kind: "sync-checkouts", projectId })
    }),
    tasks: {
      read: (projectId, path) => workspace.readWorkspaceFile({ projectId, path }),
      move: async (projectId, fromPath, toPath) => { await workspace.moveWorkspaceFile({ projectId, fromPath, toPath }); },
      list: (projectId) => workspace.listWorkspaceTasks(projectId), board: (projectId) => workspace.getWorkspaceTaskBoard(projectId),
      saveBoard: (projectId, board) => workspace.saveWorkspaceTaskBoard(projectId, board),
      create: (projectId, title, content) => workspace.createWorkspaceTaskFile(projectId, title, content),
      write: async (projectId, path, content) => { await workspace.writeWorkspaceFile({ projectId, path, content }); }
    },
    terminals: createNoraTerminalStore({
      workspaceTerminals: () => snapshot.getSnapshot().terminals,
      getLocalTerminal: () => snapshot.getLocalTerminalState(),
      openShellProjectId: () => snapshot.getSnapshot().project?.id ?? null,
      openLocalTerminal: () => session.openLocalTerminal(),
      createWorkspaceTerminal: (payload) => session.createTerminal(payload),
      sendInput: (sessionId, input) => session.sendTerminalInput(sessionId, input),
      focusWorkspaceTerminal: async (sessionId) => { await session.focusTerminal(sessionId); }
    })
  };
}
