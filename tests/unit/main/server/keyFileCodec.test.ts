import assert from "node:assert/strict";
import { mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createKeyFileCodecs } from "@main/server/keyFileCodec";

const messages = { unavailable: "unavailable", locked: "locked", unreadable: "unreadable" };

test("a server's secrets survive a restart, stay private and are refused under another key", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "nora-key-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const file = join(directory, "secret.key");
  const stored = createKeyFileCodecs(file).strict(messages).encrypt("tunnel credential");
  assert.ok(!stored.includes("tunnel"));
  if (process.platform !== "win32") assert.equal((await stat(file)).mode & 0o777, 0o600);
  const reopened = createKeyFileCodecs(file);
  assert.equal(reopened.strict(messages).decrypt(stored), "tunnel credential");
  assert.equal(reopened.standard.decrypt(stored), "tunnel credential");

  const other = createKeyFileCodecs(join(directory, "other.key"));
  assert.throws(() => other.strict(messages).decrypt(stored), /unreadable/);
  assert.equal(other.standard.decrypt(stored), "");
  assert.throws(() => other.strict(messages).decrypt("plaintext"), /unreadable/);
  assert.equal(other.standard.decrypt("saved before encryption"), "saved before encryption");
});

test("a damaged key file is reported, not replaced", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "nora-key-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const file = join(directory, "secret.key");
  await writeFile(file, "short");
  assert.throws(() => createKeyFileCodecs(file), /damaged/);
  assert.equal((await stat(file)).size, 5);
});
