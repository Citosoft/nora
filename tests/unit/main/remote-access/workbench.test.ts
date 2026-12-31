import assert from "node:assert/strict";
import { readFileSync, writeFileSync, symlinkSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { RUNTIME_ROUTES, runtimeInfoSchema } from "@shared/remote-access/runtimeApi";
import type { WorkbenchRequest, WorkbenchResponse } from "@shared/types/remote-access/workbench.types";
import type { WorkbenchFiles } from "@main/types/remote-access/workbench.types";
import type { FilesRequest } from "@shared/types/remote-access/workbench.types";
import { runtimeFixture } from "./runtimeFixture";
import { git, workbenchFixture } from "./workbenchFixture";

const at = { workspaceId: "project", checkoutPath: null };
async function ask<Kind extends WorkbenchResponse["kind"]>(files: WorkbenchFiles, request: FilesRequest, kind: Kind): Promise<Extract<WorkbenchResponse, { kind: Kind }>> {
  const response = await files.handle(request);
  if (response.kind !== kind) throw new Error(`Expected ${kind}, got ${response.kind}`);
  return response as Extract<WorkbenchResponse, { kind: Kind }>;
}

test("files are listed, read and saved, and a change made there meanwhile is never overwritten", async (t) => {
  const { files, repository } = workbenchFixture(t);
  assert.deepEqual((await ask(files, { kind: "files", ...at }, "files")).paths, ["readme.md"]);
  const { content } = await ask(files, { kind: "read-file", ...at, path: "readme.md" }, "file");
  assert.ok(content.kind === "text" && content.text === "one\n");
  const saved = await ask(files, { kind: "write-file", ...at, path: "readme.md", text: "two\n", version: content.version }, "saved");
  assert.equal(readFileSync(path.join(repository, "readme.md"), "utf8"), "two\n");
  await assert.rejects(files.handle({ kind: "write-file", ...at, path: "readme.md", text: "three\n", version: content.version }), /changed on that computer/);
  await files.handle({ kind: "write-file", ...at, path: "readme.md", text: "three\n", version: saved.version });
  await assert.rejects(files.handle({ kind: "write-file", ...at, path: "readme.md", text: "", version: null }), /already exists/);
  await files.handle({ kind: "create-directory", ...at, path: "docs" });
  await files.handle({ kind: "write-file", ...at, path: "docs/new.md", text: "", version: null });
  await files.handle({ kind: "move-file", ...at, path: "docs/new.md", toPath: "docs/renamed.md" });
  assert.deepEqual((await ask(files, { kind: "files", ...at }, "files")).paths, ["docs/renamed.md", "readme.md"]);
  await files.handle({ kind: "delete-file", ...at, path: "docs/renamed.md" });
  assert.deepEqual((await ask(files, { kind: "search-files", ...at, query: "three", caseSensitive: false }, "search-results")).results.map((result) => result.path), ["readme.md"]);
});

test("files that are not text are never offered for editing", async (t) => {
  const { files, plain } = workbenchFixture(t);
  writeFileSync(path.join(plain, "latin.txt"), Buffer.from([0x63, 0x61, 0x66, 0xe9]));
  writeFileSync(path.join(plain, "logo.png"), Buffer.from([1, 2, 3]));
  const read = async (name: string) => (await ask(files, { kind: "read-file", workspaceId: "plain", checkoutPath: null, path: name }, "file")).content;
  assert.equal((await read("latin.txt")).kind, "unavailable");
  assert.deepEqual(await read("logo.png"), { kind: "image", mimeType: "image/png", data: "AQID" });
});

test("nothing outside the workspace can be reached", async (t) => {
  const { files, root, repository } = workbenchFixture(t);
  writeFileSync(path.join(root, "secret.txt"), "secret");
  symlinkSync(root, path.join(repository, "out"));
  for (const outside of ["../secret.txt", path.join(root, "secret.txt"), "out/secret.txt"]) {
    await assert.rejects(files.handle({ kind: "read-file", ...at, path: outside }), outside);
    await assert.rejects(files.handle({ kind: "write-file", ...at, path: outside, text: "x", version: null }), outside);
  }
  assert.equal(readFileSync(path.join(root, "secret.txt"), "utf8"), "secret");
  await assert.rejects(files.handle({ kind: "files", workspaceId: "project", checkoutPath: root }), /no longer exists/);
  await assert.rejects(files.handle({ kind: "files", workspaceId: "gone", checkoutPath: null }), /no longer on that computer/);
});

test("changes are read, committed, discarded and pushed, in a worktree too", async (t) => {
  const { files, root, repository } = workbenchFixture(t);
  const remote = path.join(root, "remote.git");
  git(root, "init", "--bare", remote);
  git(repository, "remote", "add", "origin", remote);
  git(repository, "push", "-u", "origin", "main");
  writeFileSync(path.join(repository, "readme.md"), "one\ntwo\n");
  writeFileSync(path.join(repository, "extra.md"), "extra\n");
  const read = async (checkoutPath: string | null = null) => (await ask(files, { kind: "changes", workspaceId: "project", checkoutPath }, "changes")).changes;
  assert.deepEqual((await read()).files.map((file) => [file.path, file.additions]).sort(), [["extra.md", 1], ["readme.md", 1]]);
  assert.match((await ask(files, { kind: "diff", ...at, path: "readme.md", commit: null }, "diff")).diff, /\+two/);
  await files.handle({ kind: "commit", ...at, message: "Second", paths: ["readme.md"] });
  await files.handle({ kind: "discard", ...at, path: "extra.md" });
  const committed = await read();
  assert.deepEqual(committed.files, []);
  assert.deepEqual([committed.git?.branch, committed.git?.ahead, committed.git?.commits[0].subject], ["main", 1, "Second"]);
  const hash = committed.git?.commits[0].hash ?? "";
  assert.deepEqual((await ask(files, { kind: "commit-files", ...at, commit: hash }, "commit-files")).files.map((file) => file.path), ["readme.md"]);
  await files.handle({ kind: "push", ...at });
  assert.equal((await read()).git?.ahead, 0);
  const worktree = path.join(root, "worktree");
  git(repository, "worktree", "add", "-b", "feature", worktree);
  writeFileSync(path.join(worktree, "feature.md"), "");
  assert.deepEqual((await read(worktree)).files.map((file) => file.path), ["feature.md"]);
  assert.deepEqual((await read()).files, []);
  await assert.rejects(files.handle({ kind: "switch-branch", ...at, branch: "missing" }), (error: Error) => /missing/.test(error.message) && !/Command failed/.test(error.message));
});

test("a plain folder and Nora's own workspace have files but no Git", async (t) => {
  const { files } = workbenchFixture(t);
  for (const workspaceId of ["plain", "personal"]) {
    assert.deepEqual((await ask(files, { kind: "changes", workspaceId, checkoutPath: null }, "changes")).changes, { git: null, files: [], truncated: false });
    await assert.rejects(files.handle({ kind: "commit", workspaceId, checkoutPath: null, message: "x", paths: null }), /not a Git repository/);
  }
});

test("each part is offered only where it is available, and what was changed is noted without its contents", async (t) => {
  const { files, terminals } = workbenchFixture(t);
  const f = runtimeFixture(t);
  const capabilities = async () => runtimeInfoSchema.parse(await (await f.request(RUNTIME_ROUTES.info)).json()).capabilities.filter((name) => name.startsWith("workspace."));
  const send = async (request: WorkbenchRequest): Promise<number> => (await f.request(RUNTIME_ROUTES.workbench, request)).status;
  assert.deepEqual(await capabilities(), []);
  assert.equal(await send({ kind: "files", ...at }), 503);
  f.options.files = files;
  assert.deepEqual(await capabilities(), ["workspace.files"]);
  assert.equal(await send({ kind: "files", ...at }), 200);
  assert.equal(await send({ kind: "open-terminal", ...at, columns: 80, rows: 24 }), 503);
  f.options.terminals = terminals;
  assert.deepEqual(await capabilities(), ["workspace.files", "workspace.terminals"]);
  assert.equal(await send({ kind: "open-terminal", ...at, columns: 80, rows: 24 }), 200);
  assert.equal(await send({ kind: "write-file", ...at, path: "big.txt", text: "x".repeat(600_000), version: null }), 200);
  assert.deepEqual(f.audit.map(({ action, outcome }) => `${action} ${outcome}`), ["use-terminal rejected", "use-terminal accepted", "change-files accepted"]);
  assert.ok(!JSON.stringify(f.audit).includes("big.txt"));
});
