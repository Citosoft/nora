import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test, { type TestContext } from "node:test";
import { configureNoraRoot, getNoraRoot } from "@main/noraPaths";
import { createWorktreeHelpers } from "@main/orchestrator/worktrees";
import { CURRENT_WORKTREE_BASE } from "@shared/worktreeBase";
import { createProject, session, timestamp } from "./worktreeFixture";

/** A real repository with a commit on its main line and a newer one on the branch that is checked out. */
function repositoryFixture(t: TestContext, mainLine: string) {
  const root = realpathSync.native(mkdtempSync(path.join(os.tmpdir(), "nora-worktree-base-")));
  const noraRoot = getNoraRoot();
  configureNoraRoot(path.join(root, "nora"));
  t.after(() => { configureNoraRoot(noraRoot); rmSync(root, { recursive: true, force: true, maxRetries: 5 }); });
  const repository = path.join(root, "repository");
  mkdirSync(repository);
  const git = (directory: string, ...args: string[]): string => execFileSync("git", ["-c", "user.name=Test", "-c", "user.email=test@example.com", ...args],
    { cwd: directory, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  git(repository, "init", "-b", mainLine);
  git(repository, "commit", "--allow-empty", "-m", "Main line");
  git(repository, "checkout", "-b", "feature");
  git(repository, "commit", "--allow-empty", "-m", "Feature");
  const project = { ...createProject("git"), rootPath: repository };
  const helpers = createWorktreeHelpers({
    nowIso: () => timestamp, slugify: (value) => value,
    execGit: async (target, args) => ({ stdout: git(target.path, ...args), stderr: "" }),
    detectWorkspaceScripts: async () => [], readCurrentBranch: async () => "feature",
    readProjectBranches: async (target) => git(target.path, "for-each-ref", "--format=%(refname:short)", "refs/heads").split(/\r?\n/).filter(Boolean),
    getProjectTarget: (entry) => ({ path: entry.rootPath, location: entry.location }),
    getWorktreeTarget: (entry, worktree) => ({ path: worktree.path, location: worktree.location ?? entry.location }),
    findRemoteMountForPath: () => null, getActiveRemoteMounts: () => [], sessionIndexSaveState: async () => undefined,
    isWindowsUncPath: () => false, runWorktreeLifecycleScripts: async () => ({ kind: "none" })
  });
  /** Creates a worktree and says which ref it started from and which commit it has. */
  const create = async (branch: string, createdFromRef?: string): Promise<[string, string]> => {
    const planned = { ...helpers.planManagedWorktree(project, session, branch), branch, ...(createdFromRef ? { createdFromRef } : {}) };
    const worktree = await helpers.createWorktree(project, session, branch, planned);
    return [worktree.createdFromRef, git(worktree.path, "log", "-1", "--format=%s").trim()];
  };
  return { create, helpers, project };
}

test("a new worktree starts from main, a chosen branch or the current checkout", async (t) => {
  const { create, helpers, project } = repositoryFixture(t, "main");
  assert.deepEqual(await helpers.listBaseOptions(project), { branches: ["feature", "main"], defaultBase: "main" });
  assert.deepEqual(await create("from-default"), ["main", "Main line"]);
  assert.deepEqual(await create("from-feature", "feature"), ["feature", "Feature"]);
  assert.deepEqual(await create("from-current", CURRENT_WORKTREE_BASE), ["HEAD", "Feature"]);
  await assert.rejects(create("from-deleted", "deleted"), /"deleted" no longer exists/);
});

test("without main or master a new worktree starts from the current checkout", async (t) => {
  const { create } = repositoryFixture(t, "trunk");
  assert.deepEqual(await create("from-default"), ["HEAD", "Feature"]);
});
