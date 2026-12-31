import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";
import { createDeviceThreadLinks } from "@main/nora-tools/devices/links";
import { createDeviceOperations } from "@main/nora-tools/devices/operations";
import { createWorkerOperations } from "@main/nora-tools/operations/workers";
import { snapshotBot } from "@shared/bots/snapshot";
import { noraToolsStatus } from "@shared/nora-tools/catalog";
import type { Conversation } from "@shared/types/conversation/contracts.types";
import type { NativeBoot } from "@shared/ipc/types/personalizationGateway.types";
import type { NoraToolContext } from "@main/types/nora-tools/noraTools.types";
import type { NoraToolOperationOptions } from "@main/types/nora-tools/operations.types";
import { bot } from "../../shared/bots/fixtures";
import { fakeHost } from "../bots/fakeHost";
import { connectedDesktop, remoteComputer, until } from "../remote-runtimes/remoteFixture";
import { conversation } from "./fixture";

const DARYL = "daryl-server-00001";
const provider = { kind: "codex" as const, instanceId: "account-a", model: "test-model", reasoning: null, permissionPolicy: "dangerous" };
const boot = { environmentId: "local", cursor: 0, sharedBots: [], noraTools: noraToolsStatus("idle"),
  workspaces: [{ id: "web", name: "Web", kind: "repository", workspace: conversation("x").workspace }], providers: [{ kind: "claude", instanceId: "claude", label: "Claude", reportsMcp: true }],
  personalization: { defaultRole: null, workspaceRoles: {}, bots: { global: [bot("ada")], workspaces: {} } } } as unknown as NativeBoot;
const signal = new AbortController().signal;

/** This computer's tools, connected to a second one that runs the real runtime server. */
async function setup(t: TestContext) {
  const daryl = await remoteComputer(t, DARYL, "daryl");
  const desktop = connectedDesktop(t, [daryl]);
  await desktop.service.refresh();
  await until(() => desktop.service.view().runtimes[0]?.connection.status === "online", "daryl to connect");
  const directory = mkdtempSync(join(tmpdir(), "nora-device-links-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  let sequence = 0;
  const options: NoraToolOperationOptions = { host: fakeHost([bot("ada")], () => "done").host, nextId: () => `id${++sequence}`, boot: () => boot, saveBot: async () => {},
    devices: { name: "Desk", view: () => desktop.service.view(), endpoint: (id) => desktop.service.endpoint(id) }, deviceThreads: createDeviceThreadLinks(directory),
    memory: {} as never, secrets: {} as never, apps: {} as never, connectorTools: {} as never, connectors: {} as never };
  const context = (extra: Partial<Conversation> = {}): NoraToolContext => {
    const caller = conversation("nora", { provider, ...extra });
    return { conversation: caller, audience: caller.bot ? "bot" : "nora" };
  };
  const finish = (conversationId: string, text: string): void => {
    const run = daryl.execution.snapshot(conversationId).runs.at(-1);
    assert.ok(run);
    const target = { conversationId, runId: run.id, attemptId: run.attemptId };
    daryl.execution.engine.accept({ ...target, eventId: `start-${run.id}`, kind: "started", nativeConversationId: "native", nativeTurnId: "turn" });
    daryl.execution.engine.accept({ ...target, eventId: `item-${run.id}`, kind: "item", item: { kind: "message", id: `reply-${run.id}`, runId: run.id, createdAt: "2026-10-21T10:00:01.000Z", role: "assistant", text, complete: true } });
    daryl.execution.engine.accept({ ...target, eventId: `end-${run.id}`, kind: "finished", status: "completed", failure: null, usage: null });
  };
  return { daryl, desktop, directory, options, context, finish, workers: createWorkerOperations(options), devices: createDeviceOperations(options) };
}

test("list_devices shows this device and the others with what each has, and models carry their names", { timeout: 20_000 }, async (t) => {
  const { devices, context } = await setup(t);
  const { devices: listed, note } = await devices.list(context());
  assert.equal(note, null);
  assert.deepEqual(listed.map(({ id, name, workspaces, providers, problem }) => ({ id, name, workspaces, providers, problem })), [
    { id: null, name: "Desk", workspaces: ["Web"], providers: ["Claude"], problem: null },
    { id: DARYL, name: "daryl", workspaces: ["Project"], providers: ["Codex"], problem: null }
  ]);
  assert.deepEqual((await devices.models("Daryl", context()))[0].models, [{ id: "test-model", name: "Test" }]);
  assert.deepEqual((await devices.workspaces("@daryl", context())).map((entry) => entry.name), ["Project"]);
  await assert.rejects(devices.models("studio", context()), /No other device matches "studio"\. Available: daryl/);
});

test("a thread started on another device runs there on that device's permissions, and reports back", { timeout: 20_000 }, async (t) => {
  const { daryl, devices, workers, context, finish } = await setup(t);
  await assert.rejects(workers.start({ title: "Fix", prompt: "Fix it", device: "daryl" }, context()), /daryl does not have this thread's workspace\. Pass one of its own: Project/);
  const started = await workers.start({ title: "Fix", prompt: "Fix the build", device: "daryl", workspace: "project", provider: "codex", model: "test-model" }, context());
  assert.deepEqual([started.device, started.runsAs], ["daryl", "codex / test-model"]);
  const thread = daryl.execution.store.header(started.id)?.conversation;
  assert.deepEqual([thread?.title, thread?.parentId, thread?.source, thread?.workspace.environmentId, thread?.provider.permissionPolicy], ["Fix", null, undefined, "local", "native-default"],
    "an ordinary thread there, without the unrestricted mode the user chose here");
  assert.equal(daryl.execution.snapshot(started.id).runs[0]?.instruction, "Fix the build");

  const waiting = workers.wait({ mode: "all", timeoutMs: 10_000 }, context(), signal);
  finish(started.id, "The build is fixed.");
  assert.deepEqual(await waiting, [{ id: started.id, title: "Fix", device: "daryl", status: "completed", report: "The build is fixed.", failure: null }]);

  await workers.message(started.id, "Now the tests", context());
  assert.equal(daryl.execution.snapshot(started.id).runs.at(-1)?.instruction, "Now the tests");
  finish(started.id, "Tests pass.");
  assert.equal((await workers.wait({ mode: "any", timeoutMs: 10_000, ids: [started.id] }, context(), signal))[0].report, "Tests pass.");
  assert.deepEqual((await devices.readThread("daryl", started.id, 20, context())).messages.filter((entry) => entry.role === "assistant").map((entry) => entry.text), ["The build is fixed.", "Tests pass."]);
  assert.deepEqual((await devices.threads("daryl", { allWorkspaces: true, includeSettled: false, limit: 30 }, context())).map((entry) => [entry.id, entry.workspace]), [[started.id, "Project"]]);
});

test("only the thread that started one can follow it up, even after a restart", { timeout: 20_000 }, async (t) => {
  const { workers, options, directory, context } = await setup(t);
  const { id } = await workers.start({ title: "Fix", prompt: "Fix it", device: DARYL, workspace: "Project" }, context());
  await assert.rejects(workers.message(id, "More", context({ id: "someone-else" })), /No worker thread/);
  const reopened = createWorkerOperations({ ...options, deviceThreads: createDeviceThreadLinks(directory) });
  assert.equal((await reopened.message(id, "More", context())).title, "Fix");
});

test("limits on this device still hold on another one", { timeout: 20_000 }, async (t) => {
  const { workers, devices, context } = await setup(t);
  const start = { title: "Fix", prompt: "Fix it", device: "daryl", workspace: "Project" };
  await assert.rejects(workers.start({ ...start, isolation: "worktree" }, context()), /worktree cannot be created on another device/);
  await assert.rejects(workers.start({ ...start, access: "read" }, context()), /cannot enforce read-only/);
  await assert.rejects(workers.start(start, context({ workspace: { ...conversation("x").workspace, access: "read" } })), /only reads its workspace/);
  await assert.rejects(workers.start(start, context({ source: { kind: "worker" } })), /cannot start workers of its own/);
  const kept = context({ bot: snapshotBot(bot("grace")) });
  await assert.rejects(workers.start({ ...start, provider: "codex" }, kept), /kept to certain workspaces on this device/);
  await assert.rejects(devices.list(kept), /kept to certain workspaces/);
  const ada = context({ bot: snapshotBot(bot("ada")) });
  assert.deepEqual(await devices.threads("daryl", { allWorkspaces: true, includeSettled: false, limit: 30 }, ada), []);
});

test("a device that drops off is reported as unreachable instead of failing the wait", { timeout: 20_000 }, async (t) => {
  const { daryl, desktop, workers, devices, context } = await setup(t);
  const { id } = await workers.start({ title: "Fix", prompt: "Fix it", device: "daryl", workspace: "Project" }, context());
  await daryl.stop();
  await until(() => desktop.service.view().runtimes[0]?.connection.status === "offline", "daryl to go offline");
  const [report] = await workers.wait({ mode: "all", timeoutMs: 5_000 }, context(), signal);
  assert.deepEqual([report.id, report.status, report.report], [id, "unreachable", null]);
  assert.ok((await devices.list(context())).devices[1].problem);
  await assert.rejects(workers.start({ title: "x", prompt: "y", device: "daryl" }, context()), /daryl cannot be used now/);
});

test("a server, which has no account, says why it lists only itself", async () => {
  const options = { host: fakeHost([], () => null).host, nextId: () => "id", boot: () => boot, saveBot: async () => {}, memory: {}, secrets: {}, apps: {}, connectorTools: {}, connectors: {} } as unknown as NoraToolOperationOptions;
  const context: NoraToolContext = { conversation: conversation("nora"), audience: "nora" };
  const { devices, note } = await createDeviceOperations(options).list(context);
  assert.equal(devices.length, 1);
  assert.match(note ?? "", /not connected to the user's other devices/);
  await assert.rejects(createWorkerOperations(options).start({ title: "x", prompt: "y", device: "daryl" }, context), /not connected/);
});

test("an unreadable link file is ignored rather than stopping the tools", (t) => {
  const directory = mkdtempSync(join(tmpdir(), "nora-device-links-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  writeFileSync(join(directory, "device-threads.json"), "{ not json");
  t.mock.method(console, "warn", () => {});
  assert.deepEqual(createDeviceThreadLinks(directory).list(), []);
});
