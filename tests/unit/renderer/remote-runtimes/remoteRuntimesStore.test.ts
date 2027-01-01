import assert from "node:assert/strict";
import { createRemoteWorkbench } from "@/components/app/logic/remote-workbench/store";
import test from "node:test";
import { ConversationAccessError } from "@shared/conversations/errors";
import type { NativeBoot } from "@shared/ipc/types/personalizationGateway.types";
import type { ConversationEvent } from "@shared/types/conversation/contracts.types";
import type { RemoteRuntime, RemoteRuntimeConnection, RemoteRuntimesView } from "@shared/types/remote-access/remoteRuntimes.types";
import type { ConversationListener } from "@/components/app/types/conversationClient.types";
import { activeRemoteHost, landingWorkspaceId, openRemoteDraft, otherComputersNotice, presentOtherComputer, remoteHostStatus } from "@/components/app/logic/remote-runtimes/hosts";
import { matchingWorkspaces } from "@/components/app/logic/workspace-navigation/switcher";
import { createInboxStore } from "@/components/app/logic/inbox/store";
import { leavesOtherComputer } from "@/components/app/logic/remote-runtimes/localMoves";
import type { BotDefinition } from "@shared/types/bots/bots.types";
import type { RemoteRuntimesBridge } from "@shared/ipc/types/remoteRuntimesGateway.types";
import type { ThreadWorkspaceSnapshot } from "@/components/app/types/thread-workspace/state.types";
import { botChangeProblem, botDeviceProblem, newBotProblem, remoteBotChange } from "@/components/app/logic/remote-runtimes/botChanges";
import { leaveBotChat } from "@/components/app/logic/thread-workspace/leaveBotChat";
import { createReconnectingClient } from "@/components/app/logic/reconnectingClient";
import { createRemoteRuntimesStore } from "@/components/app/logic/remote-runtimes/store";
import { createThreadWorkspaceStore } from "@/components/app/logic/thread-workspace/store";
import { threadBoot, threadWorkspaceFixture } from "../threadWorkspaceFixtures";

const STUDIO = "studio-computer-01";
const SERVER = "server-computer-01";
const NAMES: Record<string, string> = { [STUDIO]: "Studio", [SERVER]: "Server" };
const online: RemoteRuntimeConnection = { status: "online" };
const offline: RemoteRuntimeConnection = { status: "offline", message: "Studio isn't answering." };
const runtime = (runtimeId: string, connection: RemoteRuntimeConnection = online): RemoteRuntime => ({ runtimeId, name: NAMES[runtimeId], environment: "desktop", sharesName: false, version: "9.0.0", update: null, canUninstall: false, offers: { files: false, terminals: false, bots: false, routines: false, software: false }, connection });
const view = (...runtimes: RemoteRuntime[]): RemoteRuntimesView => ({ status: "ready", message: null, serverStep: null, plan: null, runtimes });
const bootOf = (runtimeId: string): NativeBoot => ({ ...threadBoot, environmentId: runtimeId,
  workspaces: threadBoot.workspaces.map((entry) => ({ ...entry, workspace: { ...entry.workspace, environmentId: runtimeId } })) });
const settle = () => new Promise((resolve) => setImmediate(resolve));

const scout: BotDefinition = { id: "scout", name: "Scout", role: "", instructions: "", avatar: { seed: 1 }, scope: { kind: "global" }, revision: 1,
  binding: { kind: "codex", instanceId: "local", model: "test", reasoning: null, permissionPolicy: null } };
const unusedBots: RemoteRuntimesBridge["botDefinitions"] = async () => { throw new Error("Not used here"); };

function fixture(connected = view(), botDefinitions = unusedBots) {
  let listener: (view: RemoteRuntimesView) => void = () => {};
  let listed = connected;
  let boot: (runtimeId: string) => Promise<NativeBoot> = async (runtimeId) => bootOf(runtimeId);
  const reads: string[] = [];
  const store = createRemoteRuntimesStore({
    createRoutines: () => { throw new Error("Not used here"); },
    createWorkbench: () => createRemoteWorkbench({ request: async () => { throw new Error("Not used here"); }, releaseTerminal() {} }),
    client: { routines: async () => { throw new Error("Not used here"); }, workbench: async () => { throw new Error("Not used here"); }, terminal: async () => "", onTerminal: () => () => {}, workspaces: async () => { throw new Error("Not used here"); }, botDefinitions, setUpServer: async () => { throw new Error("Not used here"); }, agentAccounts: async () => { throw new Error("Not used here"); }, request: async () => listed, boot: (runtimeId) => { reads.push(runtimeId); return boot(runtimeId); }, onChanged: (next) => { listener = next; return () => {}; } },
    createInbox: () => createInboxStore({ client: { list: async () => ({ items: [] }), execute: async () => ({ items: [] }), onChanged: () => () => {} } }),
    createThreads: (value) => createThreadWorkspaceStore({ ...threadWorkspaceFixture().deps, boot: value })
  });
  store.start();
  return { store, reads, push: (next: RemoteRuntimesView) => listener(next), setListed(next: RemoteRuntimesView) { listed = next; }, setBoot(next: typeof boot) { boot = next; },
    host: (runtimeId: string) => store.snapshot().hosts.find((entry) => entry.runtime.runtimeId === runtimeId) };
}

test("a window that opens after the computers connected shows them at once", async () => {
  const f = fixture(view(runtime(STUDIO)));
  await settle();
  assert.equal(f.host(STUDIO)?.runtime.name, "Studio");
  assert.ok(f.host(STUDIO)?.content);
});

test("the same workspace on two computers opens on the one that was chosen", async () => {
  const f = fixture();
  f.push(view(runtime(STUDIO), runtime(SERVER)));
  f.store.open(SERVER, "project");
  assert.equal(f.store.snapshot().activeId, null, "a computer whose workspaces are unknown cannot be opened");
  await settle();
  f.store.open(SERVER, "project");
  const active = activeRemoteHost(f.store.snapshot());
  assert.equal(active?.runtime.name, "Server");
  assert.ok(active?.content);
  openRemoteDraft(active.content.threads);
  const { layout } = active.content.threads.snapshot();
  assert.equal(layout.environmentId, SERVER);
  assert.equal(layout.documents[0].workspaceId, "project");
  assert.deepEqual(f.host(STUDIO)?.content?.threads.snapshot().layout.documents, []);
  f.store.close();
  assert.equal(activeRemoteHost(f.store.snapshot()), null);
});

test("a covered workspace stays chosen until this computer's takes its place", async () => {
  const f = fixture();
  f.push(view(runtime(STUDIO)));
  await settle();
  const shown = () => { const { selectedId, activeId } = f.store.snapshot(); return [selectedId, activeId]; };
  f.store.cover();
  f.store.uncover();
  assert.deepEqual(shown(), [null, null]);
  f.store.open(STUDIO, "project");
  f.store.cover();
  assert.deepEqual(shown(), [STUDIO, null]);
  f.store.uncover();
  assert.deepEqual(shown(), [STUDIO, STUDIO]);
  f.store.cover();
  f.store.close();
  assert.deepEqual(shown(), [null, null]);
  f.store.open(STUDIO, "project");
  f.store.cover();
  f.push(view());
  assert.deepEqual(shown(), [null, null], "a computer taken off the account is no longer chosen");
});

test("browsing the inbox, apps or Home keeps the other computer's workspace, and opening something here leaves it", () => {
  const still = { browsing: true, projectChanged: false, toolOpened: false, threadOpened: false };
  assert.equal(leavesOtherComputer(still), false);
  assert.equal(leavesOtherComputer({ ...still, threadOpened: true }), true);
  assert.equal(leavesOtherComputer({ ...still, toolOpened: true }), true);
  assert.equal(leavesOtherComputer({ ...still, projectChanged: true }), true);
  assert.equal(leavesOtherComputer({ ...still, browsing: false }), true);
});

test("an open computer going offline keeps its threads, and reads its workspaces again on return", async () => {
  const f = fixture();
  f.push(view(runtime(STUDIO)));
  await settle();
  f.store.open(STUDIO, "project");
  const threads = f.host(STUDIO)?.content?.threads;
  f.push(view(runtime(STUDIO, offline)));
  assert.equal(f.store.snapshot().activeId, STUDIO);
  assert.deepEqual(f.reads, [STUDIO]);
  f.setBoot(async (runtimeId) => ({ ...bootOf(runtimeId), workspaces: [bootOf(runtimeId).workspaces[0]] }));
  f.push(view(runtime(STUDIO)));
  await settle();
  assert.deepEqual(f.reads, [STUDIO, STUDIO]);
  assert.equal(f.host(STUDIO)?.content?.threads, threads);
  assert.deepEqual(threads?.snapshot().boot.workspaces.map((entry) => entry.id), ["personal"]);
});

test("removing a computer or signing out returns to this one and ignores late answers", async () => {
  const f = fixture();
  f.push(view(runtime(STUDIO)));
  await settle();
  f.store.open(STUDIO, "project");
  let answer: (boot: NativeBoot) => void = () => {};
  f.setBoot(() => new Promise((resolve) => { answer = resolve; }));
  const signedOut: RemoteRuntimesView = { status: "signed-out", message: null, serverStep: null, plan: null, runtimes: [] };
  f.setListed(signedOut);
  f.store.refresh();
  f.push(signedOut);
  answer(bootOf(STUDIO));
  await settle();
  assert.deepEqual(f.store.snapshot(), { status: "signed-out", message: null, hosts: [], selectedId: null, activeId: null, serverStep: null, plan: null });
});

test("a computer says why its workspaces are missing, and a retry clears it", async () => {
  const f = fixture();
  f.setBoot(async () => { throw new Error("Update Nora on Studio."); });
  f.setListed(view(runtime(STUDIO)));
  f.push(view(runtime(STUDIO)));
  const loading = f.host(STUDIO);
  assert.equal(loading && remoteHostStatus(loading)?.label, "Loading…");
  await settle();
  const failed = f.host(STUDIO);
  assert.deepEqual(failed && remoteHostStatus(failed), { label: "Unavailable", detail: "Update Nora on Studio." });
  f.setBoot(async (runtimeId) => bootOf(runtimeId));
  f.store.refresh();
  await settle();
  const ready = f.host(STUDIO);
  assert.equal(ready && remoteHostStatus(ready), null);
});

test("searching finds a computer's workspaces by name or folder", async () => {
  const f = fixture();
  f.push(view(runtime(STUDIO), runtime(SERVER)));
  await settle();
  const workspaces = f.host(STUDIO)?.content?.boot.workspaces ?? [];
  const found = (query: string) => matchingWorkspaces(workspaces, query).length;
  assert.deepEqual([found(""), found(" Personal "), found("nothing")], [2, 1, 0]);
});

test("a dropped subscription resumes after its last event, but not past a cursor the computer has lost", () => {
  const opened: ConversationListener[] = []; const retries: (() => void)[] = []; const errors: string[] = []; const seen: number[] = [];
  let connected = true;
  const base = { ...threadWorkspaceFixture().deps.client, subscribe(listener: ConversationListener) { opened.push(listener); return () => {}; } };
  const client = createReconnectingClient(base, { online: () => connected, schedule: (work) => { retries.push(work); return () => {}; } });
  const event = (cursor: number) => ({ cursor }) as ConversationEvent;
  const close = client.subscribe({ after: 3, onEvent: (value) => seen.push(value.cursor), onError: (error) => errors.push(error.message) });
  opened[0].onEvent(event(4));
  opened[0].onError(new Error("Studio isn't answering."));
  retries[0]();
  assert.equal(opened[1].after, 4);
  assert.equal(opened[1].onEvents, undefined, "a listener for single events keeps getting single events");
  const lost = new ConversationAccessError({ code: "cursor", message: "Reload its history" });
  connected = false;
  opened[1].onError(lost);
  retries[1]();
  assert.equal(opened.length, 3, "a computer that has not connected yet has no cursor to compare");
  assert.deepEqual(errors, []);
  connected = true;
  opened[2].onError(lost);
  assert.deepEqual(errors, ["Reload its history"]);
  close();
  retries[1]();
  assert.equal(opened.length, 3);
  assert.deepEqual(seen, [4]);
});

test("an offline computer with this one's name is pointed out as a possible old registration", () => {
  const status = (sharesName: boolean) => remoteHostStatus({ runtime: { ...runtime(STUDIO, offline), sharesName }, content: null, error: null });
  assert.equal(status(false)?.detail, "Studio isn't answering.");
  assert.match(status(true)?.detail ?? "", /^Studio isn't answering\. .*old registration/);
});

test("another computer's Personal goes by its name, follows a rename, and gets no new threads while there is another workspace", async () => {
  const f = fixture();
  f.push(view(runtime(STUDIO)));
  await settle();
  const names = () => f.store.snapshot().hosts[0].content?.threads.snapshot().boot.workspaces.map(({ name }) => name);
  assert.deepEqual(names(), ["Studio", "Project"]);
  f.push(view({ ...runtime(STUDIO), name: "Office" }));
  assert.deepEqual(names(), ["Office", "Project"]);
  f.store.open(STUDIO, "personal");
  const threads = f.store.snapshot().hosts[0].content?.threads;
  assert.ok(threads);
  openRemoteDraft(threads);
  assert.equal(threads.snapshot().layout.focusedWorkspaceId, "project");
});

test("settings say how each computer is doing, and why the list is empty", async () => {
  const f = fixture();
  f.push(view(runtime(STUDIO), runtime(SERVER, offline)));
  await settle();
  const [studio, server] = f.store.snapshot().hosts;
  assert.deepEqual(presentOtherComputer(studio), { status: "Connected · 1 workspace", detail: null }, "its Personal is not counted");
  assert.deepEqual(presentOtherComputer(server), { status: "Offline", detail: "Studio isn't answering." });
  assert.equal(landingWorkspaceId(studio), "project", "it opens in a workspace of its own, not Personal");
  assert.equal(landingWorkspaceId(server), null, "an offline computer cannot be opened");
  const listed = f.store.snapshot();
  assert.equal(otherComputersNotice(listed), null);
  assert.equal(otherComputersNotice({ ...listed, status: "error", message: "No connection." }), "No connection.", "a failed refresh is reported beside the computers already known");
  const empty = { ...listed, hosts: [] };
  assert.match(otherComputersNotice(empty) ?? "", /None yet/);
  assert.match(otherComputersNotice({ ...empty, status: "loading" }) ?? "", /Looking/);
  assert.match(otherComputersNotice({ ...empty, status: "signed-out" }) ?? "", /Sign in/);
});

test("a workspace just added is read and opened, whatever an earlier read answers later", async () => {
  const f = fixture(view(runtime(STUDIO)));
  await settle();
  let answerEarlier: (boot: NativeBoot) => void = () => {};
  f.setBoot(() => new Promise((resolve) => { answerEarlier = resolve; }));
  f.store.refresh();
  const [first] = threadBoot.workspaces;
  const added = { ...bootOf(STUDIO), workspaces: [...bootOf(STUDIO).workspaces, { ...first, id: "added", name: "Added", workspace: { ...first.workspace, environmentId: STUDIO, projectId: "added", checkoutId: "added-checkout" } }] };
  f.setBoot(async () => added);
  await f.store.openAdded(STUDIO, "added");
  answerEarlier(bootOf(STUDIO));
  await settle();
  assert.equal(f.store.snapshot().activeId, STUDIO);
  assert.ok(f.host(STUDIO)?.content?.boot.workspaces.some((entry) => entry.id === "added"));
});

test("a bot changed on another computer shows there without waiting for the next read", async () => {
  const sent: string[] = [];
  const f = fixture(view(runtime(STUDIO)), async (runtimeId, request) => { sent.push(`${runtimeId} ${request.kind}`); return { done: true }; });
  await settle();
  const bots = { global: [scout], workspaces: {} } as unknown as NativeBoot["personalization"]["bots"];
  f.setBoot(async (runtimeId) => ({ ...bootOf(runtimeId), personalization: { ...bootOf(runtimeId).personalization, bots } }));
  const boot = await f.store.changeBots(STUDIO, { kind: "delete", botId: "old", scope: { kind: "global" } });
  assert.deepEqual(sent, [`${STUDIO} delete`]);
  assert.deepEqual(boot.personalization.bots, bots);
  assert.deepEqual(f.host(STUDIO)?.content?.threads.snapshot().boot.personalization.bots, bots);
  f.setBoot(async () => { throw new Error("away"); });
  await assert.doesNotReject(f.store.changeBots(STUDIO, { kind: "delete", botId: "old", scope: { kind: "global" } }), "the change was made, so failing to read it back is not a failure");
});

test("only bot changes are sent to the computer that has them, and only while it can take them", () => {
  assert.deepEqual(remoteBotChange({ kind: "save-bot", bot: scout, previousScope: null, seedBootstrap: true }), { kind: "save", bot: scout, previousScope: null, seedBootstrap: true });
  assert.deepEqual(remoteBotChange({ kind: "delete-bot", botId: "scout", scope: scout.scope }), { kind: "delete", botId: "scout", scope: scout.scope });
  assert.equal(remoteBotChange({ kind: "refresh-bots" }), null);
  const preset = { botId: "scout", name: "Brief", instruction: "Summarise.", schedule: { kind: "daily" as const, time: "09:00" }, runIn: "chat" as const, workspaceId: "project", timezone: "Europe/London", active: false as const, missedPolicy: "skip" as const };
  assert.deepEqual(remoteBotChange({ kind: "save-bot", bot: scout, previousScope: null, initialRoutines: [preset] }), { kind: "save", bot: scout, previousScope: null, seedBootstrap: false, initialRoutines: [preset] });
  const able = { ...runtime(STUDIO), offers: { files: false, terminals: false, bots: true, routines: false, software: false } };
  assert.equal(botChangeProblem(null), null);
  assert.equal(botChangeProblem(able), null);
  assert.match(botChangeProblem(runtime(STUDIO)) ?? "", /Update Nora on Studio/);
  assert.match(botChangeProblem({ ...able, connection: offline }) ?? "", /not connected/);
});

test("going back to Threads swaps a bot chat for the last thread, or the workspace's home", () => {
  const document = (id: string, direct = false) => ({ id, workspaceId: "project", target: { kind: "draft" }, ...(direct ? { direct: { botId: "scout" } } : {}) });
  const from = (activeId: string, ...documents: ReturnType<typeof document>[]) => {
    const done: string[] = [];
    leaveBotChat({ summaries: [], layout: { documents, openIds: documents.map((entry) => entry.id), activeId, focusedWorkspaceId: "project" } } as unknown as ThreadWorkspaceSnapshot,
      { focus: (id) => done.push(id), showHome: () => done.push("home") });
    return done;
  };
  assert.deepEqual(from("chat", document("one"), document("two"), document("chat", true)), ["two"]);
  assert.deepEqual(from("chat", document("chat", true)), ["home"]);
  assert.deepEqual(from("one", document("one"), document("chat", true)), []);
});

test("a new bot can only be made on a connected computer that takes bot changes", async () => {
  const f = fixture();
  f.push(view(runtime(STUDIO), runtime(SERVER, offline)));
  await settle();
  const [studio, server] = f.store.snapshot().hosts;
  const offering = (bots: boolean) => ({ ...studio, runtime: { ...studio.runtime, offers: { ...studio.runtime.offers, bots } } });
  assert.equal(botDeviceProblem(offering(true), true), null, "only servers depend on the plan");
  assert.equal(botDeviceProblem(offering(false), false), "Needs an update");
  assert.equal(botDeviceProblem(server, true), "Offline");
  const online = { ...studio, runtime: { ...offering(true).runtime, environment: "server" as const } };
  assert.equal(botDeviceProblem(online, false), null);
  assert.equal(botDeviceProblem(online, true), "Needs Nora Plus");
  assert.match(newBotProblem(online.runtime, true) ?? "", /needs Nora Plus/);
  assert.equal(botChangeProblem(online.runtime), null, "bots already there can still be edited");
});
