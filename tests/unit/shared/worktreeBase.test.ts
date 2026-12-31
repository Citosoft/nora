import assert from "node:assert/strict";
import test from "node:test";
import { buildWorktreeBaseOptions, pickDefaultWorktreeBase } from "@shared/worktreeBase";
import { parseCreateWorktreePayload } from "@shared/worktreeCreation";

test("new worktrees default to main, then master, never the checked-out branch", () => {
  assert.equal(pickDefaultWorktreeBase(["feature/x", "main", "master"]), "main");
  assert.equal(pickDefaultWorktreeBase(["feature/x", "master"]), "master");
  assert.equal(pickDefaultWorktreeBase(["feature/x", "develop"]), null);
  assert.deepEqual(buildWorktreeBaseOptions(["main", "dev"]), { branches: ["main", "dev"], defaultBase: "main" });
});

test("create worktree payload accepts an optional trimmed base ref", () => {
  assert.deepEqual(parseCreateWorktreePayload({ projectId: "p", branch: "feat/a", baseRef: " develop " }), { projectId: "p", branch: "feat/a", baseRef: "develop" });
  assert.deepEqual(parseCreateWorktreePayload({ projectId: "p", branch: "feat/a" }), { projectId: "p", branch: "feat/a" });
  assert.throws(() => parseCreateWorktreePayload({ projectId: "p", branch: "feat/a", baseRef: "" }));
});

test("a base ref that Git would read as an option is refused", () => {
  assert.throws(() => parseCreateWorktreePayload({ projectId: "p", branch: "feat/a", baseRef: "--force" }), /Choose a workspace/);
});
