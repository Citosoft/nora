import assert from "node:assert/strict";
import test from "node:test";
import { createSelfUpdate } from "@main/server/selfUpdate";

const published = (version: string): string => `${"a".repeat(64)}  nora-server-${version}.tar.gz\n`;
const settle = () => new Promise((resolve) => setImmediate(resolve));

function fixture(latest: () => string) {
  let time = 0;
  let checks = 0;
  const installs: { resolve(): void; reject(error: Error): void }[] = [];
  const updates = createSelfUpdate({ version: "2.5.0", releases: "https://releases.example.com", now: () => time,
    readLatest: async () => { checks += 1; return latest(); },
    install: () => new Promise<void>((resolve, reject) => { installs.push({ resolve, reject }); }) });
  return { updates, installs, checks: () => checks, pass: (ms: number) => { time += ms; } };
}

test("a newer release is offered, and checked for again only now and then", async () => {
  let version = "2.5.0";
  const { updates, checks, pass } = fixture(() => published(version));
  assert.equal((await updates.read()).status, "current");
  version = "2.6.0";
  assert.equal((await updates.read()).status, "current");
  pass(31 * 60_000);
  assert.deepEqual(await updates.read(), { version: "2.5.0", latest: "2.6.0", status: "available", releaseUrl: "https://releases.example.com/tag/v2.6.0" });
  assert.equal(checks(), 2);
});

test("an answer that is not a release means it is not known", async () => {
  assert.equal((await fixture(() => "<html>Sign in</html>").updates.read()).status, "unknown");
  assert.equal((await fixture(() => { throw new Error("offline"); }).updates.read()).status, "unknown");
});

test("an update runs once at a time, and can be tried again after it failed", async (t) => {
  t.mock.method(console, "error", () => undefined);
  const { updates, installs } = fixture(() => published("2.6.0"));
  await updates.read();
  updates.download();
  updates.download();
  assert.equal(installs.length, 1);
  assert.equal((await updates.read()).status, "downloading");
  installs[0].reject(new Error("The Nora download did not match its checksum."));
  await settle();
  assert.equal((await updates.read()).status, "available");
  updates.download();
  assert.equal(installs.length, 2);
});
