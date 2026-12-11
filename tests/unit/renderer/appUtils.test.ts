import assert from "node:assert/strict";
import test from "node:test";
import {
  getFocusedWorkspace,
  resolveCompletedTaskPath,
  resolveIncompleteTaskPath,
  resolveTaskCompletionTogglePath
} from "@/components/app/logic/appUtils";
import { createInitialState } from "@main/orchestrator/createAppInitialState";

test("resolveTaskCompletionTogglePath toggles workspace-relative task paths between open and completed", () => {
  assert.equal(
    resolveTaskCompletionTogglePath(".nora/tasks/fix-login.md", false),
    ".nora/tasks/completed/fix-login.md"
  );
  assert.equal(
    resolveTaskCompletionTogglePath(".nora/tasks/completed/fix-login.md", true),
    ".nora/tasks/fix-login.md"
  );
  assert.equal(
    resolveTaskCompletionTogglePath(".nora/tasks/sub/fix-login.md", false),
    ".nora/tasks/completed/sub/fix-login.md"
  );
  assert.equal(
    resolveTaskCompletionTogglePath(".nora/tasks/completed/sub/fix-login.md", true),
    ".nora/tasks/sub/fix-login.md"
  );
});

test("resolveCompletedTaskPath and resolveIncompleteTaskPath handle absolute paths, Windows separators, and idempotency", () => {
  assert.equal(
    resolveCompletedTaskPath("/repo/.nora/tasks/task-1.md"),
    "/repo/.nora/tasks/completed/task-1.md"
  );
  assert.equal(
    resolveIncompleteTaskPath("/repo/.nora/tasks/completed/task-1.md"),
    "/repo/.nora/tasks/task-1.md"
  );
  assert.equal(
    resolveCompletedTaskPath(".nora/tasks/completed/task-1.md"),
    ".nora/tasks/completed/task-1.md"
  );
  assert.equal(
    resolveCompletedTaskPath(".nora\\tasks\\task-1.md"),
    ".nora\\tasks\\completed\\task-1.md"
  );
  assert.equal(
    resolveIncompleteTaskPath("C:\\repo\\.nora\\tasks\\completed\\task-1.md"),
    "C:\\repo\\.nora\\tasks\\task-1.md"
  );
});

test("getFocusedWorkspace returns null when no workspace is open even if known workspaces remain listed", () => {
  const project = {
    id: "proj-1",
    name: "nora-oss",
    rootPath: "/repo/nora-oss",
    gitCommonDir: "/repo/nora-oss/.git",
    versionControl: "git" as const,
    baseBranch: "main",
    framework: null,
    platform: "darwin",
    createdAt: "2026-12-10T00:00:00.000Z",
    updatedAt: "2026-12-10T00:00:00.000Z",
    lastOpenedAt: "2026-12-10T00:00:00.000Z"
  };
  const closedState = {
    ...createInitialState(),
    project: null,
    workspaces: [{ project, sessions: [], worktrees: [], agents: [], terminals: [] }]
  };
  assert.equal(getFocusedWorkspace(closedState), null);

  const openState = { ...closedState, project };
  assert.equal(getFocusedWorkspace(openState)?.project.id, "proj-1");
});
