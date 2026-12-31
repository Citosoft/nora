import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { chmod, mkdir, mkdtemp, realpath, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test, { type TestContext } from "node:test";
import { createRemoteWorkspaces } from "@main/remote-access/workspace-setup/service";
import type { CloneRepositoryOptions } from "@main/types/githubRepoClone.types";
import { RUNTIME_ROUTES, runtimeInfoSchema } from "@shared/remote-access/runtimeApi";
import { workspacesResponseSchema } from "@shared/remote-access/workspaces";
import type { CloneState, WorkspacesRequest } from "@shared/types/remote-access/workspaces.types";
import { runtimeFixture } from "./runtimeFixture";

async function setup(t: TestContext) {
  const home = await realpath(await mkdtemp(path.join(os.tmpdir(), "nora-remote-workspaces-")));
  t.after(() => rm(home, { recursive: true, force: true }));
  await mkdir(path.join(home, "dev", "app", ".git"), { recursive: true });
  await mkdir(path.join(home, "dev", ".cache"));
  await writeFile(path.join(home, "dev", "notes.txt"), "");
  const added: string[] = [];
  const clones: { options: CloneRepositoryOptions; finish(folder: string): void; fail(error: Error): void }[] = [];
  const workspaces = createRemoteWorkspaces({ homeDirectory: home, nextId: randomUUID, async addFolder(folder) { added.push(folder); return path.basename(folder); },
    clone: (options) => new Promise((finish, fail) => { options.signal.addEventListener("abort", () => fail(new Error("Clone cancelled."))); clones.push({ options, finish, fail }); }) });
  t.after(() => workspaces.close());
  const clone = async (request: WorkspacesRequest): Promise<{ cloneId: string; state: CloneState }> => {
    const response = await workspaces.handle(request);
    assert.ok(response.kind === "clone");
    return response;
  };
  return { home, dev: path.join(home, "dev"), added, clones, workspaces, clone };
}

test("only folders are listed, with Git and hidden ones marked", async (t) => {
  const { home, dev, workspaces } = await setup(t);
  const response = await workspaces.handle({ kind: "browse", path: "~/dev" });
  assert.ok(response.kind === "folders");
  assert.deepEqual(response.listing, { currentPath: dev, parentPath: home, homeDirectory: home, isGitRepository: false, entries: [
    { name: ".cache", path: path.join(dev, ".cache"), isGitRepository: false, isHidden: true },
    { name: "app", path: path.join(dev, "app"), isGitRepository: true, isHidden: false }] });
  const start = await workspaces.handle({ kind: "browse", path: "~" });
  assert.ok(start.kind === "folders" && start.listing.currentPath === home);
});

test("a folder that cannot be opened says why", { skip: process.platform === "win32" || process.getuid?.() === 0 }, async (t) => {
  const { dev, workspaces } = await setup(t);
  await symlink(path.join(dev, "app"), path.join(dev, "linked"));
  await symlink(path.join(dev, "gone"), path.join(dev, "broken"));
  const response = await workspaces.handle({ kind: "browse", path: dev });
  assert.ok(response.kind === "folders");
  assert.deepEqual(response.listing.entries.map((entry) => entry.name), [".cache", "app", "linked"]);
  const locked = path.join(dev, ".cache");
  await chmod(locked, 0);
  try { await assert.rejects(workspaces.handle({ kind: "browse", path: locked }), /does not have permission/); }
  finally { await chmod(locked, 0o700); }
  await assert.rejects(workspaces.handle({ kind: "browse", path: path.join(dev, "gone") }), /does not exist/);
  await assert.rejects(workspaces.handle({ kind: "add", path: path.join(dev, "notes.txt") }), /is not a folder/);
  await assert.rejects(workspaces.handle({ kind: "browse", path: "dev" }), /full folder path/);
});

test("a clone reports its progress and ends as a workspace, one at a time", async (t) => {
  const { dev, workspaces, clones, clone, added } = await setup(t);
  const { cloneId, state } = await clone({ kind: "clone", repository: "nora/app", parentPath: "~/dev" });
  assert.equal(state.status, "running");
  assert.equal(clones[0].options.parentDirectory, dev);
  assert.equal(clones[0].options.githubToken, undefined, "the computer signs in to Git by itself");
  clones[0].options.onProgress("Receiving objects: 50%");
  assert.deepEqual((await clone({ kind: "clone-status", cloneId })).state, { status: "running", detail: "Receiving objects: 50%" });
  await assert.rejects(workspaces.handle({ kind: "clone", repository: "nora/other", parentPath: dev }), /already being cloned/);
  clones[0].finish(path.join(dev, "cloned"));
  await new Promise(setImmediate);
  assert.deepEqual((await clone({ kind: "clone-status", cloneId })).state, { status: "done", workspaceId: "cloned" });
  assert.deepEqual(added, [path.join(dev, "cloned")]);
});

test("a failed or cancelled clone adds nothing", async (t) => {
  const { dev, workspaces, clones, clone, added } = await setup(t);
  const failed = await clone({ kind: "clone", repository: "nora/app", parentPath: dev });
  clones[0].fail(new Error("Repository not found."));
  await new Promise(setImmediate);
  assert.deepEqual((await clone({ kind: "clone-status", cloneId: failed.cloneId })).state, { status: "failed", message: "Repository not found." });
  const cancelled = await clone({ kind: "clone", repository: "nora/app", parentPath: dev });
  await clone({ kind: "cancel-clone", cloneId: cancelled.cloneId });
  await new Promise(setImmediate);
  assert.deepEqual((await clone({ kind: "clone-status", cloneId: cancelled.cloneId })).state, { status: "failed", message: "Clone cancelled." });
  assert.deepEqual(added, []);
  await assert.rejects(workspaces.handle({ kind: "clone-status", cloneId: randomUUID() }), /no longer known/);
});

test("the endpoint is offered only where workspaces can be added, and notes what was added but not what was looked at", async (t) => {
  const { dev, workspaces } = await setup(t);
  const f = runtimeFixture(t);
  const capabilities = async () => runtimeInfoSchema.parse(await (await f.request(RUNTIME_ROUTES.info)).json()).capabilities;
  assert.ok(!(await capabilities()).includes("workspaces.add"));
  assert.equal((await f.request(RUNTIME_ROUTES.workspaces, { kind: "browse", path: "~" })).status, 503);
  f.options.workspaces = workspaces;
  assert.ok((await capabilities()).includes("workspaces.add"));
  assert.equal((await f.request(RUNTIME_ROUTES.workspaces, { kind: "browse", path: "~" })).status, 200);
  assert.deepEqual(f.audit, []);
  const response = await f.request(RUNTIME_ROUTES.workspaces, { kind: "add", path: path.join(dev, "app") });
  assert.deepEqual(workspacesResponseSchema.parse(await response.json()), { kind: "added", workspaceId: "app" });
  assert.equal((await f.request(RUNTIME_ROUTES.workspaces, { kind: "add", path: path.join(dev, "gone") })).status, 404);
  assert.deepEqual(f.audit.map(({ action, outcome, targetId }) => ({ action, outcome, targetId })),
    [{ action: "add-workspace", outcome: "accepted", targetId: null }, { action: "add-workspace", outcome: "rejected", targetId: null }]);
  assert.equal((await f.request(RUNTIME_ROUTES.workspaces, { kind: "browse", path: "~" }, { Authorization: "Bearer other.token.signature" })).status, 403);
});
