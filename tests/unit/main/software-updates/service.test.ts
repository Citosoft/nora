import assert from "node:assert/strict";
import test from "node:test";
import { createSoftwareUpdates } from "@main/software-updates/service";
import type { AppUpdates, SoftwareUpdatesDeps, UpdateMethod } from "@main/types/software-updates/service.types";
import type { AppSoftware, Software } from "@shared/types/software-updates/software.types";

const definitions = ["claude", "codex", "cursor", "kiro"].map((id) => ({ id, label: id, npmPackage: id === "cursor" || id === "kiro" ? null : id, selfUpdate: null, releases: null, installer: null }));
const command = (id: string): UpdateMethod => ({ kind: "command", command: { executable: id, args: [], binDirectory: null } });

function fixture(change: Partial<SoftwareUpdatesDeps> = {}) {
  const installed: Record<string, string> = { claude: "2.0.0", codex: "0.45.0", cursor: "1.0.0", kiro: "1.0.0" };
  const latest: Record<string, string> = { claude: "2.1.0", codex: "0.45.0" };
  const runs: { id: string; finish(error?: Error): void }[] = [];
  let now = 0;
  let checks = 0;
  let refreshed = 0;
  const service = createSoftwareUpdates({
    definitions, async detect() { checks += 1; return definitions.map(({ id }) => ({ id, detected: true, detectedCommand: id, detectedPath: id, detectionProbe: null, detectionStdout: null, detectionStderr: null })); },
    readInstalledVersion: async (id) => installed[id] ?? null, fetchLatestVersion: async ({ id }) => latest[id] ?? null,
    method: async ({ id }) => id === "kiro" ? { kind: "manual", reason: "By hand." } : command(id),
    run: ({ executable: id }) => new Promise((resolve, reject) => { runs.push({ id, finish: (error) => error ? reject(error) : resolve() }); }),
    canInstall: () => false, install: async () => {}, onFound: async () => {}, onUpdated: async () => { refreshed += 1; }, now: () => now, ...change
  });
  return { service, installed, latest, runs, setNow(value: number) { now = value; }, checks: () => checks, refreshed: () => refreshed };
}
const statuses = (software: Software) => Object.fromEntries(software.providers.map(({ id, update }) => [id, update.status]));
const settle = () => new Promise((resolve) => setImmediate(resolve));
const read = { kind: "read", recheck: false } as const;

test("each provider says whether it is current, and a check answers for a while", async () => {
  const f = fixture();
  assert.deepEqual(statuses(await f.service.handle(read)), { claude: "available", codex: "current", cursor: "unknown", kiro: "manual" });
  f.latest.codex = "0.46.0";
  assert.equal(statuses(await f.service.handle(read)).codex, "current");
  assert.equal(statuses(await f.service.handle({ kind: "read", recheck: true })).codex, "available");
  f.setNow(60 * 60_000);
  await Promise.all([f.service.handle(read), f.service.handle(read)]);
  assert.equal(f.checks(), 3, "two readers share a check");
});

test("providers are updated one at a time and read again afterwards", async () => {
  const f = fixture();
  f.latest.codex = "0.46.0";
  assert.deepEqual(statuses(await f.service.handle({ kind: "update-providers", providerIds: ["claude", "codex", "codex", "kiro", "nonsense"] })), { claude: "waiting", codex: "waiting", cursor: "unknown", kiro: "manual" });
  await settle();
  assert.deepEqual(f.runs.map(({ id }) => id), ["claude"]);
  await f.service.handle({ kind: "update-providers", providerIds: ["claude"] });
  f.installed.claude = "2.1.0";
  f.runs[0].finish();
  await settle();
  assert.deepEqual(statuses(await f.service.handle(read)), { claude: "current", codex: "updating", cursor: "unknown", kiro: "manual" });
  assert.equal(f.refreshed(), 1);
  f.runs[1].finish(new Error("disk full"));
  await settle();
  assert.deepEqual((await f.service.handle(read)).providers[1].update, { status: "failed", message: "disk full" });
  assert.equal(f.runs.length, 2, "asking again while it waited did not queue it twice");
  // An updater that did nothing has not updated it.
  await f.service.handle({ kind: "update-providers", providerIds: ["codex"] });
  await settle();
  f.runs[2].finish();
  await settle();
  assert.deepEqual((await f.service.handle(read)).providers[1].update, { status: "failed", message: "Its updater finished, but it is still 0.45.0." });
  assert.equal(statuses(await f.service.handle({ kind: "read", recheck: true })).codex, "available");
});

test("Nora's own update is downloaded only when there is one, and never on a server", async () => {
  const f = fixture();
  await assert.rejects(f.service.handle({ kind: "update-app" }), /cannot update itself/);
  assert.equal((await f.service.handle(read)).app, null);
  let status: AppSoftware["status"] = "current";
  let downloads = 0;
  const app: AppUpdates = { read: async () => ({ version: "2.0.0", latest: "2.1.0", status, releaseUrl: null }), check: async () => { status = "available"; }, download() { downloads += 1; status = "downloading"; } };
  f.service.attachApp(app);
  await f.service.handle({ kind: "update-app" });
  assert.equal(downloads, 0);
  assert.equal((await f.service.handle({ kind: "read", recheck: true })).app?.status, "available");
  assert.equal((await f.service.handle({ kind: "update-app" })).app?.status, "downloading");
  await f.service.handle({ kind: "update-app" });
  assert.equal(downloads, 1);
});

test("a provider Nora can install is offered until it is there, and a failed installation can be tried again", async () => {
  let present = false;
  const attempts: ((error?: Error) => void)[] = [];
  const f = fixture({
    canInstall: (id) => id === "claude",
    async detect() { return present ? [{ id: "claude", detected: true, detectedCommand: "claude", detectedPath: "claude", detectionProbe: null, detectionStdout: null, detectionStderr: null }] : []; },
    install: () => new Promise((resolve, reject) => { attempts.push((error) => error ? reject(error) : resolve(undefined)); }),
    method: async () => ({ kind: "with-nora" })
  });
  assert.deepEqual((await f.service.handle(read)).providers, [{ id: "claude", label: "claude", installed: false, version: null, latest: null, update: { status: "not-installed" } }]);
  assert.deepEqual((await f.service.handle({ kind: "install-provider", providerId: "codex" })).providers.length, 1, "only what Nora can install");
  await f.service.handle({ kind: "install-provider", providerId: "claude" });
  await settle();
  assert.equal(statuses(await f.service.handle({ kind: "install-provider", providerId: "claude" })).claude, "updating");
  assert.equal(attempts.length, 1);
  attempts[0](new Error("No space left."));
  await settle();
  assert.deepEqual((await f.service.handle(read)).providers[0].update, { status: "failed", message: "No space left." });
  assert.equal(f.refreshed(), 0);
  await f.service.handle({ kind: "install-provider", providerId: "claude" });
  await settle();
  present = true;
  attempts[1]();
  await settle();
  const [claude] = (await f.service.handle(read)).providers;
  assert.deepEqual([claude.installed, claude.version, claude.update.status, f.refreshed()], [true, "2.0.0", "with-nora", 1]);
});
