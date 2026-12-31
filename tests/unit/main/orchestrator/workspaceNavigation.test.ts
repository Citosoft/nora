import { createWorkspaceNavigationHelpers } from "@main/orchestrator/workspaceNavigation";
import type { WorkspaceTarget } from "@main/types/internal.types";
import type { AppState } from "@shared/appTypes";
import assert from "node:assert/strict";
import test from "node:test";

const emptySnapshot = {
  screen: "project-selector",
  project: null,
  workspaces: []
} as unknown as AppState;

test("openDirectSshProject resolves and verifies the remote folder before opening", async () => {
  const openedTargets: WorkspaceTarget[] = [];
  const helpers = createWorkspaceNavigationHelpers({
    getSnapshot: () => emptySnapshot,
    updateState: () => undefined,
    refreshProjectState: async () => emptySnapshot,
    openProject: async (target) => {
      openedTargets.push(target);
      return emptySnapshot;
    },
    getProjectTarget: (project) => ({ path: project.rootPath, location: project.location }),
    loadIndexedProjects: async () => [],
    resolveAndVerifyRemoteDirectory: async () => ({
      host: "10.0.0.5",
      user: "alice",
      port: 2222,
      alias: "devbox",
      resolvedPath: "/home/alice/dev/app",
      homeDirectory: "/home/alice",
      isGitRepository: true
    })
  });

  await helpers.openDirectSshProject({
    host: "10.0.0.5",
    user: "alice",
    port: 2222,
    remotePath: "",
    alias: "devbox"
  });

  assert.deepEqual(openedTargets, [
    {
      path: "/home/alice/dev/app",
      location: {
        kind: "ssh",
        host: "10.0.0.5",
        user: "alice",
        port: 2222,
        remotePath: "/home/alice/dev/app",
        alias: "devbox"
      }
    }
  ]);
});

test("openDirectSshProject rejects without opening a blank workspace when SSH verification fails", async () => {
  let openProjectCalled = false;
  const helpers = createWorkspaceNavigationHelpers({
    getSnapshot: () => emptySnapshot,
    updateState: () => undefined,
    refreshProjectState: async () => emptySnapshot,
    openProject: async () => {
      openProjectCalled = true;
      return emptySnapshot;
    },
    getProjectTarget: (project) => ({ path: project.rootPath, location: project.location }),
    loadIndexedProjects: async () => [],
    resolveAndVerifyRemoteDirectory: async () => {
      throw new Error("Permission denied (publickey).");
    }
  });

  await assert.rejects(
    helpers.openDirectSshProject({
      host: "bad.example.com",
      user: "alice",
      remotePath: ""
    }),
    /Permission denied/
  );
  assert.equal(openProjectCalled, false);
});
