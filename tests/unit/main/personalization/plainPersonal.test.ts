import assert from "node:assert/strict";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { configureNoraRoot, getNoraRoot, getPersonalWorkspaceDir } from "@main/noraPaths";
import { createCheckoutInspector } from "@main/execution/workspaceGit";
import { createGetProjectMetadata, localProjectFolderExists } from "@main/orchestrator/workspaceTarget";

test("Personal opens without Git, while other folders and nested repositories still require inspection", async (t) => {
  const before = getNoraRoot();
  const root = await realpath(await mkdtemp(join(tmpdir(), "nora-personal-")));
  t.after(async () => { configureNoraRoot(before); await rm(root, { recursive: true, force: true }); });
  configureNoraRoot(root);
  const path = getPersonalWorkspaceDir();
  await mkdir(path);
  const inspect = createCheckoutInspector(join(root, "missing-git"));
  assert.deepEqual(await inspect(path), { rootPath: path, versionControl: "none", branch: "" });
  const metadata = createGetProjectMetadata({
    execGit: async () => { throw new Error("unexpected Git"); },
    getGitProgressCommand: async () => { throw new Error("unexpected Git"); },
    nowIso: () => new Date().toISOString(),
    detectWorkspaceFramework: async () => null,
    detectWorkspaceInstructionFile: async () => null,
    computeWorkspaceProjectId: () => "personal",
    getWorkspaceLocation: () => ({ kind: "local" }),
    projectFolderExists: localProjectFolderExists
  });
  assert.equal((await metadata({ path })).versionControl, "none");
  await assert.rejects(inspect(root));
  await writeFile(join(root, ".git"), "gitdir: elsewhere");
  await assert.rejects(inspect(path));
  await assert.rejects(metadata({ path }), /unexpected Git/);
});
