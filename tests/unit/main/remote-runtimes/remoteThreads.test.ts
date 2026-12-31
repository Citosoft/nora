import assert from "node:assert/strict";
import test from "node:test";
import { createLocalEndpoint } from "@main/execution/localEndpoint";
import { RUNTIME_ROUTES } from "@shared/remote-access/runtimeApi";
import type { ConversationCommand, ConversationEvent } from "@shared/types/conversation/contracts.types";
import type { ConversationClient } from "@/components/app/types/conversationClient.types";
import { createConversationClient } from "@/components/app/clients/createConversationClient";
import { FixtureSubscriber, GatewayFixture } from "../execution/gatewayFixture";
import { directoryEntry, connectedDesktop, remoteComputer, until } from "./remoteFixture";

const STUDIO = "studio-computer-01";
const SERVER = "server-computer-01";
const provider = { kind: "codex" as const, instanceId: "account-a", model: "test-model", reasoning: null, permissionPolicy: "native-default" };
const create = (environmentId: string, title: string): ConversationCommand => ({ kind: "create", commandId: "create", conversationId: "thread", title, parentId: null, provider,
  workspace: { projectId: "project", environmentId, checkoutId: "checkout", path: "/test/project", branch: "main", access: "write" } });
const rename = (title: string): ConversationCommand => ({ kind: "rename", commandId: `rename-${title}`, conversationId: "thread", title });
const submit = (runId: string): ConversationCommand => ({ kind: "submit", commandId: `submit-${runId}`, conversationId: "thread", runId, instruction: `Work on ${runId}` });

function follow(client: ConversationClient, after: number) {
  const events: ConversationEvent[] = []; const errors: Error[] = [];
  const close = client.subscribe({ after, conversationId: "thread", onEvent: (event) => events.push(event), onError: (error) => errors.push(error) });
  const titles = () => events.flatMap(({ payload }) => payload.kind === "conversation" ? [payload.conversation.title] : []);
  return { events, errors, close, titles };
}

test("each computer's threads stay separate, even when their IDs are identical", { timeout: 20_000 }, async (t) => {
  const [studio, server] = await Promise.all([remoteComputer(t, STUDIO, "Studio"), remoteComputer(t, SERVER, "Server")]);
  const desktop = connectedDesktop(t, [studio, server]);
  const here = await remoteComputer(t, "this-computer-0001", "This computer");
  const local = createLocalEndpoint({ ...here.options.host, outputFilePath: () => { throw new Error("unused"); }, mcp: async () => { throw new Error("unused"); },
    mcpApp: async () => { throw new Error("unused"); }, account: async () => { throw new Error("unused"); }, skills: async () => { throw new Error("unused"); } });
  await desktop.service.refresh();
  assert.deepEqual(desktop.service.view().runtimes.map((entry) => entry.name), ["Studio", "Server"], "this computer is not offered to itself");
  const window = new GatewayFixture({ resolveEndpoint: (id) => id === "local" ? local : desktop.service.endpoint(id) });
  t.after(() => window.dispose());
  const bridge = window.bridge(new FixtureSubscriber(1));
  const clients = { local: createConversationClient(bridge, "local"), studio: createConversationClient(bridge, STUDIO), server: createConversationClient(bridge, SERVER) };

  await clients.local.execute(create("local", "Here"));
  await clients.studio.execute(create(STUDIO, "On Studio"));
  await clients.server.execute(create(SERVER, "On Server"));
  for (const [client, environmentId, title] of [[clients.local, "local", "Here"], [clients.studio, STUDIO, "On Studio"], [clients.server, SERVER, "On Server"]] as const) {
    const [summary] = await client.summaries();
    assert.equal(summary.conversation.title, title);
    assert.equal(summary.conversation.workspace.environmentId, environmentId);
    assert.equal((await client.header("thread"))?.conversation.workspace.environmentId, environmentId);
  }
  assert.equal(studio.execution.store.header("thread")?.conversation.workspace.environmentId, "local", "the computer keeps its own name for itself");

  await clients.studio.execute(rename("Renamed"));
  assert.equal(server.execution.store.header("thread")?.conversation.title, "On Server");
  await assert.rejects(clients.studio.execute({ ...create(SERVER, "Wrong computer"), commandId: "wrong", conversationId: "wrong" }), /different computer/);
  await assert.rejects(clients.studio.openOutputFile("thread", "item", "/etc/hosts"), /not available yet/);
});

test("a window follows a remote thread live without a request for each update, and in full", { timeout: 20_000 }, async (t) => {
  const studio = await remoteComputer(t, STUDIO, "Studio");
  const desktop = connectedDesktop(t, [studio]);
  await desktop.service.refresh();
  const online = () => desktop.service.view().runtimes[0]?.connection.status === "online";
  await until(online, "the connection");
  const window = new GatewayFixture({ resolveEndpoint: desktop.service.endpoint });
  t.after(() => window.dispose());
  const client = createConversationClient(window.bridge(new FixtureSubscriber(1)), STUDIO);
  const { cursor } = await client.execute(create(STUDIO, "First"));
  const view = follow(client, cursor);
  // Let the stream catch up with the create before counting.
  await studio.options.host.execute(rename("Second"));
  await until(() => view.titles().includes("Second"), "the first rename");
  const reads = () => desktop.requests.filter((path) => path === RUNTIME_ROUTES.threadRead).length;
  const before = reads();
  for (const title of ["Third", "Fourth", "Fifth"]) {
    await studio.options.host.execute(rename(title));
    await until(() => view.titles().includes(title), title);
  }
  assert.equal(reads(), before);

  await studio.options.host.execute(submit("one"));
  const all = () => studio.execution.store.events(cursor, 200, "thread").map((event) => event.cursor);
  await until(() => view.events.length === all().length, "the submitted message");
  assert.deepEqual(view.events.map((event) => event.cursor), all());
  assert.deepEqual(view.errors, []);

  await studio.stop();
  await until(() => !online(), "the connection to drop");
  await studio.options.host.execute(rename("While away"));
  await assert.rejects(client.summaries(), /Studio isn't answering/);
  await studio.restart();
  await desktop.service.refresh();
  await until(() => view.titles().includes("While away"), "updates made while disconnected");
  assert.deepEqual(view.events.map((event) => event.cursor), all(), "nothing is lost or repeated across a reconnect");
  assert.deepEqual(view.errors, []);
  view.close();
});

test("signing out or removing a computer ends its connection at once", { timeout: 20_000 }, async (t) => {
  const [studio, server] = await Promise.all([remoteComputer(t, STUDIO, "Studio"), remoteComputer(t, SERVER, "Server")]);
  const desktop = connectedDesktop(t, [studio, server]);
  assert.equal(desktop.service.view().status, "idle");
  assert.deepEqual(desktop.requests, [], "nothing connects until the list is asked for");
  await desktop.service.refresh();
  const removed = desktop.service.endpoint(SERVER); const kept = desktop.service.endpoint(STUDIO);
  assert.ok(removed && kept);
  desktop.setListed([studio.entry]);
  await desktop.service.refresh();
  assert.equal(desktop.service.endpoint(SERVER), null);
  assert.equal(desktop.service.endpoint(STUDIO), kept, "an unchanged computer keeps its connection");
  await assert.rejects(removed.read({ schemaVersion: 1, environmentId: SERVER, kind: "summaries" }), /no longer connected/);
  let closed = 0;
  kept.watch({ onChange() {}, onClosed: () => { closed += 1; } });
  desktop.setSession(null);
  assert.equal(closed, 1);
  assert.deepEqual(desktop.service.view(), { status: "signed-out", message: null, serverStep: null, plan: null, runtimes: [] });
  await assert.rejects(kept.read({ schemaVersion: 1, environmentId: STUDIO, kind: "summaries" }), /no longer connected/);
  desktop.setSession({ userId: "someone-else", sessionId: "other" });
  assert.equal(desktop.service.endpoint(STUDIO), null);
});

test("another computer's workspaces arrive under its own ID, checkouts included", { timeout: 20_000 }, async (t) => {
  const studio = await remoteComputer(t, STUDIO, "Studio");
  const [workspace] = studio.boot.workspaces;
  studio.boot.workspaces = [{ ...workspace, checkouts: [{ ...workspace.workspace, checkoutId: "worktree", path: "/test/worktree" }] }];
  const desktop = connectedDesktop(t, [studio]);
  await desktop.service.refresh();
  const boot = await desktop.service.endpoint(STUDIO)?.boot();
  assert.ok(boot);
  assert.equal(boot.environmentId, STUDIO);
  assert.deepEqual([boot.workspaces[0].workspace, ...boot.workspaces[0].checkouts ?? []].map((entry) => [entry.environmentId, entry.checkoutId]),
    [[STUDIO, "checkout"], [STUDIO, "worktree"]]);
  await studio.stop();
  await assert.rejects(async () => desktop.service.endpoint(STUDIO)?.boot(), /Studio isn't answering/);
});

test("a server can be removed while it is connected, since nobody is at it to turn it off", { timeout: 20_000 }, async (t) => {
  const box = await remoteComputer(t, "server-computer-01", "Build box");
  box.entry.environment = "server";
  const desktop = connectedDesktop(t, [box]);
  await desktop.service.refresh();
  await until(() => desktop.service.view().runtimes[0]?.connection.status === "online", "the server to connect");
  await desktop.service.remove(box.entry.installationId, false);
  assert.deepEqual(desktop.removed, [box.entry.installationId]);
  assert.deepEqual(desktop.service.view().runtimes, []);
});

test("only an offline computer can be removed, and a list already on its way does not bring it back", { timeout: 20_000 }, async (t) => {
  const old = await remoteComputer(t, "old-desk-computer-01", "desk");
  const desktop = connectedDesktop(t, [old]);
  const status = () => desktop.service.view().runtimes[0]?.connection.status;
  await desktop.service.refresh();
  await until(() => status() === "online", "the computer to connect");
  assert.equal(desktop.service.view().runtimes[0].sharesName, true, "the same name apart from .local and case");
  await assert.rejects(desktop.service.remove(old.entry.installationId, false), /not offline/);
  await assert.rejects(desktop.service.remove("this-computer-0001", false), /no longer on your account/);
  await old.stop();
  await until(() => status() === "offline", "the computer to go offline");
  desktop.failChanges(true);
  await assert.rejects(desktop.service.remove(old.entry.installationId, false), /could not be removed/);
  assert.equal(desktop.service.view().runtimes.length, 1);
  assert.deepEqual(desktop.removed, []);
  desktop.failChanges(false);
  let release = () => {};
  desktop.holdLists(new Promise((resolve) => { release = resolve; }));
  const refreshed = desktop.service.refresh();
  const removal = desktop.service.remove(old.entry.installationId, false);
  release();
  await Promise.all([refreshed, removal]);
  assert.deepEqual(desktop.removed, [old.entry.installationId]);
  assert.deepEqual(desktop.service.view().runtimes, []);
});

test("a computer can be renamed whether or not it is connected, and a list already on its way does not undo it", { timeout: 20_000 }, async (t) => {
  const box = await remoteComputer(t, STUDIO, "Studio");
  const desktop = connectedDesktop(t, [box]);
  const listed = () => desktop.service.view().runtimes[0];
  await desktop.service.refresh();
  await until(() => listed()?.connection.status === "online", "the computer to connect");
  const endpoint = desktop.service.endpoint(STUDIO);
  let release = () => {};
  desktop.holdLists(new Promise((resolve) => { release = resolve; }));
  const refreshed = desktop.service.refresh();
  const renaming = desktop.service.rename(STUDIO, "Editing Mac");
  release();
  await Promise.all([refreshed, renaming]);
  assert.equal(listed().name, "Editing Mac");
  assert.equal(desktop.service.endpoint(STUDIO), endpoint, "its connection is kept");
  await box.stop();
  await until(() => listed().connection.status === "offline", "the computer to go offline");
  await desktop.service.rename(STUDIO, "Old Mac");
  assert.equal(listed().name, "Old Mac");
  desktop.failChanges(true);
  await assert.rejects(desktop.service.rename(STUDIO, "Another"), /Old Mac could not be renamed/);
  await assert.rejects(desktop.service.rename("this-computer-0001", "Another"), /no longer on your account/);
  assert.equal(listed().name, "Old Mac");
});

test("this computer takes on a name another device gave it, unless it was just renamed here", { timeout: 20_000 }, async (t) => {
  const desktop = connectedDesktop(t, []);
  desktop.setListed([directoryEntry("this-computer-0001", "Kitchen Mac")]);
  await desktop.service.refresh();
  assert.equal(desktop.ownName(), "Kitchen Mac");
  let release = () => {};
  desktop.holdLists(new Promise((resolve) => { release = resolve; }));
  const refreshed = desktop.service.refresh();
  desktop.setOwnName("Office Mac");
  release();
  await refreshed;
  assert.equal(desktop.ownName(), "Office Mac");
});
