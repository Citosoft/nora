import assert from "node:assert/strict";
import test from "node:test";
import {
  resolveCompletedTaskPath,
  resolveIncompleteTaskPath,
  resolveTaskCompletionTogglePath
} from "@/components/app/logic/appUtils";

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
