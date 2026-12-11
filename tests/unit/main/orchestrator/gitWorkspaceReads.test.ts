import assert from "node:assert/strict";
import test from "node:test";
import { createWorkspaceGitBindings } from "@main/orchestrator/gitWorkspaceReads";
import type { WorkspaceGitExec, WorkspaceTarget } from "@main/types/internal.types";

const target: WorkspaceTarget = { path: "/repo", location: { kind: "local" } };

const patch = (path: string, added: string) =>
  `diff --git a/${path} b/${path}\n--- a/${path}\n+++ b/${path}\n@@ -1 +1,2 @@\n context\n+${added}\n`;

test("readGitChanges reads every tracked patch with one diff instead of one process per file", async () => {
  const calls: string[] = [];
  const execGit: WorkspaceGitExec = async (_target, args) => {
    const command = args.join(" ");
    calls.push(command);
    if (command === "status --short") return { stdout: " M a.ts\n M b.ts\n?? new.ts\n", stderr: "" };
    if (command === "diff --name-only -z --no-renames --no-ext-diff") return { stdout: "a.ts\0b.ts\0", stderr: "" };
    if (command === "diff --no-color --no-renames --no-ext-diff") return { stdout: patch("a.ts", "one") + patch("b.ts", "two"), stderr: "" };
    if (command === "diff --no-index -- /dev/null new.ts") {
      throw Object.assign(new Error("differences"), { code: 1, stdout: "diff --git a/new.ts b/new.ts\n+++ b/new.ts\n+x\n+y\n" });
    }
    throw new Error(`unexpected git ${command}`);
  };

  const changes = await createWorkspaceGitBindings(execGit).readGitChanges(target);

  assert.deepEqual(changes.map((change) => [change.path, change.status, change.additions]), [["a.ts", "M", 1], ["b.ts", "M", 1], ["new.ts", "??", 2]]);
  assert.match(changes[1].diff, /\+two/);
  assert.equal(calls.length, 4);
});

test("readGitChanges skips diff reads for a clean worktree", async () => {
  const calls: string[] = [];
  const execGit: WorkspaceGitExec = async (_target, args) => { calls.push(args.join(" ")); return { stdout: "", stderr: "" }; };
  assert.deepEqual(await createWorkspaceGitBindings(execGit).readGitChanges(target), []);
  assert.deepEqual(calls, ["status --short"]);
});
