import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { chmod, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test, { type TestContext } from "node:test";
import { cloneRepository } from "@main/helpers/cloneRepository";

/** Puts a stand-in for git first on the PATH. */
async function fakeGit(t: TestContext, script: string): Promise<string> {
  const root = await mkdtemp(path.join(os.tmpdir(), "nora-clone-"));
  await mkdir(path.join(root, "bin"));
  await writeFile(path.join(root, "bin", "git"), `#!/bin/sh\n${script}\n`);
  await chmod(path.join(root, "bin", "git"), 0o755);
  const before = process.env.PATH;
  process.env.PATH = `${path.join(root, "bin")}${path.delimiter}${before ?? ""}`;
  t.after(async () => { process.env.PATH = before; await rm(root, { recursive: true, force: true }); });
  return root;
}
const skip = process.platform === "win32";

test("a cancelled clone stops git and leaves no folder behind", { skip, timeout: 10_000 }, async (t) => {
  // git clone's last argument is the new folder.
  const root = await fakeGit(t, 'for last; do :; done; mkdir -p "$last"; echo $$ > "$last.pid"; echo "Receiving objects: 1%" >&2; exec sleep 30');
  const controller = new AbortController();
  const progress: string[] = [];
  await assert.rejects(cloneRepository({ repository: "https://gitlab.example.com/nora/app.git", parentDirectory: root, signal: controller.signal,
    onProgress(detail) { progress.push(detail); if (detail.startsWith("Receiving")) controller.abort(); } }), /Clone cancelled/);
  assert.equal(progress.at(-1), "Receiving objects: 1%");
  assert.equal(existsSync(path.join(root, "app")), false);
  const pid = Number(readFileSync(path.join(root, "app.pid"), "utf8"));
  assert.ok(pid > 0);
  assert.throws(() => process.kill(pid, 0), /ESRCH/, "git is no longer running");
});

test("a clone that fails gives git's reason", { skip }, async (t) => {
  const root = await fakeGit(t, 'echo "fatal: unable to reach the server" >&2; exit 128');
  await assert.rejects(cloneRepository({ repository: "https://gitlab.example.com/nora/app.git", parentDirectory: root, signal: new AbortController().signal, onProgress() {} }), /unable to reach the server/);
});
