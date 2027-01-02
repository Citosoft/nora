import assert from "node:assert/strict";
import test from "node:test";
import { describeUpdates, listComputerUpdates, summarizeUpdates } from "@/components/app/logic/software-updates/computers";
import { describeDevice, hasSoftware, oldestCheck } from "@/components/app/logic/software-updates/status";
import { createSoftwareUpdatesStore } from "@/components/app/logic/software-updates/store";
import { NO_REMOTE_RUNTIMES } from "@/components/app/logic/remote-runtimes/store";
import type { RemoteHost, RemoteRuntimesState } from "@/components/app/types/remoteRuntimes.types";
import type { ComputerKey, ComputerUpdates } from "@/components/app/types/softwareUpdates.types";
import type { RemoteRuntime, ServerSetupOutcome } from "@shared/types/remote-access/remoteRuntimes.types";
import type { AppSoftware, ProviderUpdateState, Software, SoftwareRequest } from "@shared/types/software-updates/software.types";

const SERVER = "server-0000-0001";
const STUDIO = "studio-0000-0001";
const target = { destination: "daryl", port: null };
const app = (status: AppSoftware["status"], version = "2.1.0"): AppSoftware => ({ version, latest: "2.2.0", status, releaseUrl: null });
const software = (status: ProviderUpdateState["status"], own: AppSoftware | null = null): Software => ({ checkedAt: "2026-12-30T00:00:00.000Z", app: own, providers: [{ id: "codex", label: "Codex", installed: true, version: status === "current" ? "2.0.0" : "1.0.0", latest: "2.0.0",
  update: status === "manual" ? { status, reason: "By hand." } : status === "failed" ? { status, message: "No." } : { status } }] });
const runtime = (change: Partial<RemoteRuntime> = {}): RemoteRuntime => ({ runtimeId: SERVER, name: "daryl", environment: "server", sharesName: false, connection: { status: "online" }, version: "2.0.0",
  update: { from: "2.0.0", to: "2.1.0", target }, offers: { files: true, terminals: true, bots: true, routines: true, software: true }, canUninstall: true, ...change });
const host = (value: RemoteRuntime): RemoteHost => ({ runtime: value, content: null, error: null, inboxItems: [], inbox: { snapshot: () => { throw new Error("unused"); } } as never });
const settle = () => new Promise((resolve) => setImmediate(resolve));

function fixture(runtimes: RemoteRuntime[]) {
  let remote: RemoteRuntimesState = { ...NO_REMOTE_RUNTIMES.snapshot(), status: "ready", hosts: runtimes.map(host) };
  const listeners = new Set<() => void>();
  const answers = new Map<ComputerKey, Software>();
  const requests: [ComputerKey, SoftwareRequest["kind"]][] = [];
  const setups: { kind: string; finish(outcome: ServerSetupOutcome | Error): void }[] = [];
  const timers = new Set<() => void>();
  const reloads: string[] = [];
  const store = createSoftwareUpdatesStore({
    client: { async request(key, request) { requests.push([key, request.kind]); const answer = answers.get(key); if (!answer) throw new Error("Not reachable."); return answer; } },
    remote: { snapshot: () => remote, subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); }, reload(runtimeId) { reloads.push(runtimeId); },
      setUpServer: (request) => new Promise((resolve, reject) => { setups.push({ kind: request.kind, finish: (outcome) => outcome instanceof Error ? reject(outcome) : resolve(outcome) }); }) },
    schedule(work) { timers.add(work); return () => timers.delete(work); }
  });
  return { store, answers, requests, setups, timers, reloads,
    tick() { const due = [...timers]; timers.clear(); for (const work of due) work(); return settle(); },
    setRuntimes(next: RemoteRuntime[]) { remote = { ...remote, hosts: next.map(host) }; for (const listener of [...listeners]) listener(); },
    list: () => listComputerUpdates(store.snapshot(), remote, "Desk") };
}

test("every device is listed with what can be updated, and an offline one keeps its versions but offers nothing", async () => {
  const f = fixture([runtime(), runtime({ runtimeId: STUDIO, name: "Studio", environment: "desktop", update: null })]);
  f.answers.set(null, software("available", app("available"))); f.answers.set(SERVER, software("available")); f.answers.set(STUDIO, software("current", app("manual")));
  f.store.start();
  await settle();
  const list = f.list();
  assert.deepEqual(list.map(({ name, nora, providerIds, noraReady, available }) => [name, nora.status, providerIds.length, noraReady, available]),
    [["Desk", "available", 1, true, 2], ["daryl", "server-available", 1, true, 2], ["Studio", "manual", 0, false, 1]]);
  const summary = summarizeUpdates(list);
  assert.deepEqual([summary.available, summary.ready, summary.computers], [5, 4, 3]);
  assert.equal(describeUpdates(summary), "5 updates available on 3 devices.");
  f.setRuntimes([runtime({ connection: { status: "offline", message: "Asleep." }, update: null })]);
  const [, daryl] = f.list();
  assert.deepEqual([daryl.away, daryl.providers.length, daryl.available], ["Offline", 1, 0]);
});

test("a server this computer has no address for updates itself", async () => {
  const f = fixture([runtime({ update: { from: "2.0.0", to: "2.1.0", target: null } })]);
  f.answers.set(null, software("current", app("current"))); f.answers.set(SERVER, software("current", app("available", "2.0.0")));
  f.store.start();
  await settle();
  const [, daryl] = f.list();
  assert.deepEqual([daryl.nora.status, daryl.nora.latest, daryl.noraReady], ["available", "2.2.0", true]);
  f.store.updateAll(f.list());
  await settle();
  assert.deepEqual(f.requests.at(-1), [SERVER, "update-app"]);
  assert.equal(f.setups.length, 0);
});

test("a server without a known address is left out of a bulk update, and an older desktop is compared with this one", async () => {
  const f = fixture([runtime({ update: { from: "2.0.0", to: "2.1.0", target: null } }),
    runtime({ runtimeId: STUDIO, name: "Studio", environment: "desktop", update: null, offers: { ...runtime().offers, software: false } })]);
  f.answers.set(null, software("current", app("current"))); f.answers.set(SERVER, software("current"));
  f.store.start();
  await settle();
  const [, daryl, studio] = f.list();
  assert.deepEqual([daryl.available, daryl.noraReady], [1, false]);
  assert.deepEqual(studio.nora, { version: "2.0.0", latest: "2.1.0", status: "manual", releaseUrl: null });
  assert.match(studio.notice ?? "", /Update Nora there first/);
  assert.ok(!f.requests.some(([key]) => key === STUDIO));
  f.store.updateAll(f.list());
  await settle();
  assert.equal(f.setups.length, 0);
});

test("updating everything does a server's providers before Nora there, and follows them until they finish", async () => {
  const f = fixture([runtime()]);
  f.answers.set(null, software("available", app("available"))); f.answers.set(SERVER, software("available"));
  f.store.start();
  await settle();
  f.answers.set(SERVER, software("updating")); f.answers.set(null, software("updating", app("downloading")));
  f.store.updateAll(f.list());
  await settle();
  assert.deepEqual(f.requests.slice(2), [[null, "update-providers"], [null, "update-app"], [SERVER, "update-providers"]]);
  assert.equal(f.setups.length, 0, "Nora waits for the providers");
  assert.equal(f.list()[1].nora.status, "waiting");
  assert.equal(summarizeUpdates(f.list()).busy, true);
  f.answers.set(SERVER, software("current")); f.answers.set(null, software("current", app("ready")));
  await f.tick();
  assert.deepEqual(f.setups.map(({ kind }) => kind), ["update"]);
  assert.equal(f.list()[1].nora.status, "updating");
  assert.equal(f.timers.size, 0, "nothing left to follow");
  const before = f.requests.length;
  f.setRuntimes([runtime({ version: "2.1.0", update: null })]);
  f.setups[0].finish({ status: "done", runtimeId: SERVER, note: null });
  await settle();
  assert.equal(f.list()[1].nora.status, "current");
  assert.deepEqual(f.requests.slice(before), [[SERVER, "read"]], "the new version is asked what it has");
});

test("a failed server update can be tried again and does not hold up the next server", async () => {
  const other = runtime({ runtimeId: STUDIO, name: "second" });
  const f = fixture([runtime(), other]);
  for (const key of [null, SERVER, STUDIO]) f.answers.set(key, software("current"));
  f.store.start();
  await settle();
  f.store.updateAll(f.list());
  await settle();
  assert.deepEqual(f.list().slice(1).map(({ nora }) => nora.status), ["updating", "waiting"]);
  f.setups[0].finish(new Error("Permission denied"));
  await settle();
  const [, first, second] = f.list();
  assert.ok(first.nora.status === "failed");
  assert.equal(first.nora.message, "Permission denied");
  assert.deepEqual([first.noraReady, second.nora.status], [true, "updating"]);
});

test("an outdated provider that has to be updated by hand is counted but left out of a bulk update", async () => {
  const f = fixture([]);
  f.answers.set(null, software("manual"));
  f.store.start();
  await settle();
  const summary = summarizeUpdates(f.list());
  assert.deepEqual([summary.available, summary.ready], [1, 0]);
});

test("a server waiting its turn can be cancelled", async () => {
  const f = fixture([runtime()]);
  f.answers.set(null, software("current")); f.answers.set(SERVER, software("updating"));
  f.store.start();
  await settle();
  f.store.updateServer(SERVER, target);
  await settle();
  f.store.cancelServer(SERVER);
  f.answers.set(SERVER, software("current"));
  await f.tick();
  assert.deepEqual([f.setups.length, f.list()[1].nora.status], [0, "server-available"]);
});

test("installing a provider on another computer is followed until it is there, then that computer is read again", async () => {
  const f = fixture([runtime({ update: null })]);
  const answer = (installed: boolean, status: "not-installed" | "updating" | "with-nora"): Software => ({ checkedAt: "2026-12-30T00:00:00.000Z", app: null,
    providers: [{ id: "claude", label: "Claude", installed, version: installed ? "2.0.0" : null, latest: null, update: { status } }] });
  f.answers.set(null, software("current")); f.answers.set(SERVER, answer(false, "not-installed"));
  f.store.start();
  await settle();
  assert.deepEqual([f.list()[1].available, f.list()[1].providerIds.length, f.reloads.length], [0, 0, 0], "not an update");
  f.answers.set(SERVER, answer(false, "updating"));
  f.store.installProvider(SERVER, "claude");
  await settle();
  assert.equal(summarizeUpdates(f.list()).busy, true);
  f.answers.set(SERVER, answer(true, "with-nora"));
  await f.tick();
  assert.deepEqual(f.reloads, [SERVER]);
  assert.equal(f.timers.size, 0);
});

test("a closed device still says what is going on there, and never hides a failure behind an update", () => {
  const provider = (label: string, status: "current" | "available" | "updating" | "unknown" | "not-installed" | "failed", installed = true) =>
    ({ id: label, label, installed, version: "1.0.0", latest: "2.0.0", update: status === "failed" ? { status, message: "No." } : { status } });
  const device = (change: Partial<ComputerUpdates> = {}): ComputerUpdates => ({ computer: SERVER, name: "daryl", environment: "server", away: null, checkedAt: "2026-12-30T00:00:00.000Z", loading: false, notice: null,
    nora: { version: "2.3.2", latest: null, status: "current" }, providers: [provider("Codex", "current")], providerIds: [], noraReady: false, available: 0, ...change });
  const texts = (change: Partial<ComputerUpdates>) => { const { tone, text } = describeDevice(device(change)); return [tone, text]; };
  assert.deepEqual(texts({}), ["normal", "Up to date · Nora 2.3.2 · 1 provider"]);
  assert.deepEqual(texts({ providers: [provider("Codex", "unknown")] }), ["normal", "No updates found · Nora 2.3.2 · 1 provider"]);
  assert.deepEqual(texts({ available: 1, providers: [provider("Claude", "available"), provider("Cursor", "failed")] }), ["error", "Cursor failed to update"]);
  assert.deepEqual(texts({ providers: [provider("Claude", "updating"), provider("Cursor", "failed")] }), ["busy", "Updating Claude…"]);
  assert.deepEqual(texts({ providers: [provider("Claude", "updating", false)] }), ["busy", "Installing Claude…"]);
  assert.deepEqual(texts({ providers: [provider("Claude", "not-installed", false)] }), ["normal", "No providers installed"]);
  // It goes away while Nora is being replaced there.
  assert.deepEqual(texts({ away: "Offline", nora: { version: "2.3.2", latest: "2.4.0", status: "updating" }, providers: [provider("Cursor", "failed")] }), ["busy", "Updating Nora…"]);
  const never = device({ away: "Offline", nora: { version: null, latest: null, status: "unknown" }, providers: [] });
  assert.deepEqual([describeDevice(never).text, hasSoftware(never), hasSoftware(device())], ["Offline", false, true]);
  assert.equal(oldestCheck([device(), device({ checkedAt: "2026-12-29T00:00:00.000Z" }), device({ away: "Offline", checkedAt: "2026-01-01T00:00:00.000Z" })]), Date.parse("2026-12-29T00:00:00.000Z"));
});
