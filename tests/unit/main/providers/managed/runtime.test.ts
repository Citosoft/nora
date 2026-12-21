import assert from "node:assert/strict";
import test from "node:test";
import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { configureNoraRoot, getNoraRoot } from "@main/noraPaths";
import { managedRelease, needsManagedUpdate, unpackVerified } from "@main/providers/managed/runtime";

test("supported provider downloads are versioned and pinned", () => {
  for (const platform of ["darwin", "linux", "win32"] as const) {
    for (const arch of ["x64", "arm64"] as const) {
      for (const kind of ["claude", "codex"] as const) {
        const release = managedRelease(kind, platform, arch);
        assert.ok(release);
        assert.match(release.checksum, /^sha512-[A-Za-z0-9+/]{86}==$/);
        assert.equal(new URL(release.url).origin, "https://registry.npmjs.org");
        assert.ok(release.executable.endsWith(platform === "win32" ? kind + ".exe" : kind));
      }
    }
  }
  assert.equal(managedRelease("codex", "freebsd", "x64"), null);
});

test("an invalid download is rejected before extraction", async () => {
  const root = await mkdtemp(join(tmpdir(), "provider-test-"));
  try {
    const file = join(root, "bad.tgz");
    await writeFile(file, "corrupt");
    await assert.rejects(unpackVerified(file, root, "sha512-wrong"), /checksum/);
    assert.deepEqual(await readdir(root), ["bad.tgz"]);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("updates require an earlier installation, and stop once the pinned version exists", async (t) => {
  const previous = getNoraRoot();
  const root = await mkdtemp(join(tmpdir(), "provider-update-"));
  t.after(async () => { configureNoraRoot(previous); await rm(root, { recursive: true, force: true }); });
  configureNoraRoot(root);
  const release = managedRelease("claude");
  if (!release) return;
  assert.equal(await needsManagedUpdate("claude"), false);
  const old = join(release.directory, "..", "..", "0.0.1", basename(release.directory));
  await mkdir(old, { recursive: true });
  await writeFile(join(old, release.executable), "old");
  assert.equal(await needsManagedUpdate("claude"), true);
  await mkdir(release.directory, { recursive: true });
  await writeFile(join(release.directory, release.executable), "current");
  assert.equal(await needsManagedUpdate("claude"), false);
});
