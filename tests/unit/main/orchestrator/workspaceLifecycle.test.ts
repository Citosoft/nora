import { createInitialState } from "@main/orchestrator/createAppInitialState";
import { createWorkspaceLifecycleHelpers } from "@main/orchestrator/workspaceLifecycle";
import type { WorkspaceLifecycleDeps } from "@main/types/orchestratorWorkspaceLifecycle.types";
import type { AppState, ProjectSummary } from "@shared/appTypes";
import { isPersonalWorkspace } from "@shared/personalization/workspaces";
import type { NativeWorkspace } from "@shared/types/personalization/workspaces.types";
import assert from "node:assert/strict";
import test from "node:test";

const timestamp = "2026-12-10T00:00:00.000Z";

function makeProject(overrides: Partial<ProjectSummary> & Pick<ProjectSummary, "id" | "name" | "rootPath">): ProjectSummary {
  return {
    versionControl: "none",
    gitCommonDir: "",
    location: { kind: "local" },
    baseBranch: "",
    framework: null,
    platform: "darwin",
    createdAt: timestamp,
    updatedAt: timestamp,
    lastOpenedAt: timestamp,
    ...overrides
  };
}

function createDeps(
  getState: () => AppState,
  setState: (next: AppState) => void,
  overrides: Partial<WorkspaceLifecycleDeps> = {}
): WorkspaceLifecycleDeps {
  return {
    getSnapshot: getState,
    updateState: (updater) => setState(updater(getState())),
    clearRuntimeState: () => {},
    persistWorkspaceState: async () => {},
    stopAllAgents: async () => {},
    loadRecentProjects: async () => [],
    removeRecentProject: async () => [],
    saveRecentProjects: async () => {},
    loadIndexedProjects: async () => [],
    removeIndexedProject: async () => {},
    saveAllProjects: async () => {},
    removeProjectSessions: async () => {},
    readActiveRemoteMounts: async () => [],
    refreshWorkspaceSummaries: async () => {},
    suppressWorkspace: () => {},
    getProjectMetadata: async () => {
      throw new Error("not found");
    },
    getProjectsDir: () => "/tmp/nora-projects",
    removeDirectory: async () => {},
    pathIsWithinAnyMount: () => false,
    createFallbackProjectTarget: (projectRoot, indexedProject) => ({
      path: projectRoot,
      location: indexedProject ? indexedProject.location : { kind: "local" }
    }),
    getManagedWorktreePaths: async () => [],
    removeManyDirectories: async () => {},
    ...overrides
  };
}

test("removeProject rejects removing the Personal workspace by path without mutating state", async () => {
  const personal = makeProject({ id: "personal-id", name: "Personal", rootPath: "/home/user/.nora/Personal" });
  let state: AppState = {
    ...createInitialState(),
    screen: "workspace",
    project: personal
  };

  let suppressed = false;
  let removedIndexed = false;
  let removedSessions = false;
  let removedRecent = false;

  const helpers = createWorkspaceLifecycleHelpers(
    createDeps(
      () => state,
      (next) => {
        state = next;
      },
      {
        loadIndexedProjects: async () => [personal],
        isPersonalWorkspace: (root) => root === personal.rootPath,
        suppressWorkspace: () => {
          suppressed = true;
        },
        removeIndexedProject: async () => {
          removedIndexed = true;
        },
        removeProjectSessions: async () => {
          removedSessions = true;
        },
        removeRecentProject: async () => {
          removedRecent = true;
          return [];
        }
      }
    )
  );

  await assert.rejects(
    () => helpers.removeProject(personal.rootPath),
    /Personal workspace cannot be removed/
  );
  assert.equal(suppressed, false);
  assert.equal(removedIndexed, false);
  assert.equal(removedSessions, false);
  assert.equal(removedRecent, false);
  assert.equal(state.project?.id, personal.id);
});

test("removeProject rejects removing the Personal workspace when matched by resolved project id", async () => {
  const personal = makeProject({ id: "personal-id", name: "Personal", rootPath: "/home/user/.nora/Personal" });
  let state: AppState = {
    ...createInitialState(),
    screen: "workspace",
    project: personal
  };

  let suppressed = false;
  let removedIndexed = false;

  const helpers = createWorkspaceLifecycleHelpers(
    createDeps(
      () => state,
      (next) => {
        state = next;
      },
      {
        loadIndexedProjects: async () => [personal],
        isPersonalWorkspace: (_root, projectId) => projectId === personal.id,
        suppressWorkspace: () => {
          suppressed = true;
        },
        removeIndexedProject: async () => {
          removedIndexed = true;
        }
      }
    )
  );

  await assert.rejects(
    () => helpers.removeProject(personal.rootPath),
    /Personal workspace cannot be removed/
  );
  assert.equal(suppressed, false);
  assert.equal(removedIndexed, false);
  assert.equal(state.project?.id, personal.id);
});

test("removeProject still removes non-personal workspaces", async () => {
  const project = makeProject({ id: "repo-1", name: "nora-oss", rootPath: "/dev/nora-oss" });
  let state: AppState = {
    ...createInitialState(),
    screen: "workspace",
    project
  };

  const removedIds: string[] = [];
  const removedSessionIds: string[] = [];

  const helpers = createWorkspaceLifecycleHelpers(
    createDeps(
      () => state,
      (next) => {
        state = next;
      },
      {
        loadIndexedProjects: async () => [project],
        isPersonalWorkspace: (root, id) => root === "/home/user/.nora/Personal" || id === "personal-id",
        removeIndexedProject: async (id) => {
          removedIds.push(id);
        },
        removeProjectSessions: async (id) => {
          removedSessionIds.push(id);
        }
      }
    )
  );

  const next = await helpers.removeProject(project.rootPath);
  assert.deepEqual(removedIds, [project.id]);
  assert.deepEqual(removedSessionIds, [project.id]);
  assert.equal(next.project, null);
  assert.equal(next.screen, "project-selector");
});

test("isPersonalWorkspace matches personal entries by id or rootPath and ignores non-personal entries", () => {
  const workspaces: NativeWorkspace[] = [
    {
      id: "personal-1",
      name: "Personal",
      kind: "personal",
      workspace: {
        projectId: "personal-1",
        environmentId: "local",
        checkoutId: "registration:personal-1",
        path: "/Users/test/.nora/Personal",
        branch: "",
        access: "write",
        versionControl: "none"
      }
    },
    {
      id: "repo-1",
      name: "nora-oss",
      kind: "repository",
      workspace: {
        projectId: "repo-1",
        environmentId: "local",
        checkoutId: "registration:repo-1",
        path: "/Users/test/dev/nora-oss",
        branch: "main",
        access: "write",
        versionControl: "git"
      }
    }
  ];

  assert.equal(isPersonalWorkspace(workspaces, { id: "personal-1" }), true);
  assert.equal(isPersonalWorkspace(workspaces, { rootPath: "/Users/test/.nora/Personal" }), true);
  assert.equal(isPersonalWorkspace(workspaces, { id: "repo-1", rootPath: "/Users/test/dev/nora-oss" }), false);
  assert.equal(isPersonalWorkspace([], { id: "personal-1", rootPath: "/Users/test/.nora/Personal" }), false);
});
