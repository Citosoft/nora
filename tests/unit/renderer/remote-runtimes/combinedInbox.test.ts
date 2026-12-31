import assert from "node:assert/strict";
import { createRemoteWorkbench } from "@/components/app/logic/remote-workbench/store";
import test from "node:test";
import { describeAttention } from "@shared/conversations/attention";
import type { InboxCommand, InboxItem } from "@shared/types/inbox/inbox.types";
import type { ComputerInbox } from "@shared/types/inbox/computers.types";
import type { Conversation, ConversationCommand, RuntimeRequest } from "@shared/types/conversation/contracts.types";
import type { RemoteRuntime, RemoteRuntimesView } from "@shared/types/remote-access/remoteRuntimes.types";
import { createComputerInboxClient } from "@/components/app/clients/inboxClient";
import { canOpenInboxItem } from "@/components/app/logic/inbox/presentation";
import { buildInboxSections, inboxViewCounts, placeInboxItems, unreadUpdateIds } from "@/components/app/logic/inbox/sections";
import { createInboxStore } from "@/components/app/logic/inbox/store";
import { itemComputer } from "@/components/app/logic/remote-runtimes/hosts";
import { remoteInboxActions } from "@/components/app/logic/remote-runtimes/inboxActions";
import { createRemoteRuntimesStore } from "@/components/app/logic/remote-runtimes/store";
import { createThreadWorkspaceStore } from "@/components/app/logic/thread-workspace/store";
import { buildHomeFocusList } from "@/components/app/logic/workspace-home/focus";
import { homeThreadRows } from "@/components/app/logic/workspace-home/homeThreads";
import { conversation } from "../../main/nora-tools/fixture";
import { threadBoot, threadWorkspaceFixture } from "../threadWorkspaceFixtures";

const STUDIO = "studio-computer-01";
const SERVER = "server-computer-01";
const NOW = "2026-12-24T12:00:00.000Z";
const FILTER = { view: "all", workspaceId: null, query: "" } as const;
const runtime = (runtimeId: string, name: string, online = true): RemoteRuntime => ({ runtimeId, name, environment: "desktop", sharesName: false, version: "9.0.0", update: null, canUninstall: false, offers: { files: false, terminals: false, bots: false, routines: false, software: false },
  connection: online ? { status: "online" } : { status: "offline", message: `${name} isn't answering.` } });
const view = (...runtimes: RemoteRuntime[]): RemoteRuntimesView => ({ status: "ready", message: null, serverStep: null, plan: null, runtimes });

const thread = (environmentId: string): Conversation => { const base = conversation("thread"); return { ...base, workspace: { ...base.workspace, projectId: "project", environmentId } }; };
const approval: RuntimeRequest = { kind: "approval", id: "ask", runId: "r", attemptId: "a", nativeId: "n", status: "pending", createdAt: NOW, expiresAt: "", title: "Run npm test?", options: [{ id: "allow", label: "Allow" }] };
const base = { workspaceId: "project", readAt: null, snoozedUntil: null };
const request = (environmentId: string, occurredAt: string): InboxItem => ({ ...base, kind: "request", id: "request:ask", occurredAt, conversation: thread(environmentId), request: approval,
  notice: describeAttention(thread(environmentId), null, approval) });
const outcome = (environmentId: string, occurredAt: string): InboxItem => ({ ...base, kind: "outcome", id: "outcome:thread:r", occurredAt, conversation: thread(environmentId),
  run: { id: "r", state: "completed", createdAt: occurredAt, updatedAt: occurredAt, failure: null }, preview: "Done" });
const workflow: InboxItem = { ...base, kind: "workflow", id: "workflow:w", occurredAt: NOW, projectId: "project", runId: "w", workflowName: "Ship", objective: "Ship it", status: "paused", stopReason: null };

/** Two other computers, whose inboxes main would push. */
function fixture() {
  let inboxes: ComputerInbox[] = [];
  let show: (view: RemoteRuntimesView) => void = () => {};
  const pushes = new Set<(inboxes: ComputerInbox[]) => void>();
  const marks: [string, InboxCommand][] = [];
  const sent: [string, ConversationCommand][] = [];
  const bridge = { listComputers: async () => inboxes, onComputersChanged(listener: (next: ComputerInbox[]) => void) { pushes.add(listener); return () => { pushes.delete(listener); }; },
    async executeOnComputer(runtimeId: string, command: InboxCommand) { marks.push([runtimeId, command]); return inboxes; } };
  const store = createRemoteRuntimesStore({
    createRoutines: () => { throw new Error("Not used here"); },
    createWorkbench: () => createRemoteWorkbench({ request: async () => { throw new Error("Not used here"); }, releaseTerminal() {} }),
    client: { routines: async () => { throw new Error("Not used here"); }, workbench: async () => { throw new Error("Not used here"); }, terminal: async () => "", onTerminal: () => () => {}, workspaces: async () => { throw new Error("Not used here"); }, botDefinitions: async () => { throw new Error("Not used here"); }, setUpServer: async () => { throw new Error("Not used here"); }, agentAccounts: async () => { throw new Error("Not used here"); }, request: async () => view(), onChanged: (next) => { show = next; return () => {}; },
      boot: async (runtimeId) => ({ ...threadBoot, environmentId: runtimeId, workspaces: threadBoot.workspaces.map((entry) => ({ ...entry, workspace: { ...entry.workspace, environmentId: runtimeId } })) }) },
    createInbox: (runtimeId) => createInboxStore({ client: createComputerInboxClient(bridge, runtimeId) }),
    createThreads: (boot, _online, unread) => {
      const { deps } = threadWorkspaceFixture();
      return createThreadWorkspaceStore({ ...deps, boot, unread, client: { ...deps.client,
        async summaries() { return [{ conversation: thread(boot.environmentId), latestRun: null, queuedCount: 0, pendingRequestCount: 0 }]; },
        async execute(command) { sent.push([boot.environmentId, command]); return { cursor: 0 } as never; } } });
    }
  });
  store.start();
  const push = (next: ComputerInbox[]): void => { inboxes = next; for (const listener of [...pushes]) listener(next); };
  const host = (runtimeId: string) => { const found = store.snapshot().hosts.find((entry) => entry.runtime.runtimeId === runtimeId); assert.ok(found); return found; };
  return { store, marks, sent, pushes, push, host, show: (next: RemoteRuntimesView) => show(next) };
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

test("every computer's items share one list, and only those that can be dealt with now are counted", async () => {
  const f = fixture();
  f.show(view(runtime(STUDIO, "Studio"), runtime(SERVER, "Server", false)));
  await settle();
  f.push([{ runtimeId: STUDIO, items: [request(STUDIO, "2026-12-24T10:00:00.000Z"), outcome(STUDIO, "2026-12-24T11:30:00.000Z")] },
    { runtimeId: SERVER, items: [request(SERVER, "2026-12-24T08:00:00.000Z"), outcome(SERVER, "2026-12-24T11:45:00.000Z")] }]);
  await settle();
  const items = placeInboxItems([request("local", "2026-12-24T09:00:00.000Z"), outcome("local", "2026-12-24T11:00:00.000Z")], f.store.snapshot().hosts);
  const [needsYou, updates] = buildInboxSections(items, FILTER, NOW);
  assert.deepEqual(needsYou.items.map(({ computer }) => computer?.name ?? "here"), ["Server", "here", "Studio"], "the longest waiting first");
  assert.deepEqual(updates.items.map(({ computer }) => computer?.name ?? "here"), ["Server", "Studio", "here"], "the newest first");
  assert.equal(new Set(items.map((entry) => entry.key)).size, 6, "identical item IDs stay apart");
  assert.equal(needsYou.items[0].computer?.online, false);
  assert.deepEqual(inboxViewCounts(items, null, NOW).map(({ count }) => count), [4, 2, 2, 0]);
  assert.deepEqual([...unreadUpdateIds([updates])], [[STUDIO, ["outcome:thread:r"]], [null, ["outcome:thread:r"]]]);
  assert.deepEqual(buildInboxSections(items, { ...FILTER, workspaceId: "project" }, NOW).flatMap((section) => section.items).map(({ computer }) => computer), [null, null],
    "the same project on another computer is a different workspace");
  assert.equal(buildInboxSections(items, { ...FILTER, query: "studio" }, NOW).flatMap((section) => section.items).length, 2);
});

test("an answer goes to the computer that asked, and its row stays busy until the question has left", async () => {
  const f = fixture();
  const item = request(STUDIO, NOW);
  assert.ok(item.kind === "request");
  f.show(view(runtime(STUDIO, "Studio"), runtime(SERVER, "Server")));
  await settle();
  f.push([{ runtimeId: STUDIO, items: [item] }, { runtimeId: SERVER, items: [request(SERVER, NOW)] }]);
  await settle();
  const errors: string[] = [];
  const actions = remoteInboxActions(f.store, f.store.openThread, STUDIO, (message) => errors.push(message));
  let answered = false;
  const answering = actions.respond(item, { kind: "approval", optionId: "allow" }).then(() => { answered = true; });
  await settle();
  assert.deepEqual(f.sent.map(([runtimeId, command]) => [runtimeId, command.kind]), [[STUDIO, "respond"]]);
  assert.equal(answered, false);
  f.push([{ runtimeId: STUDIO, items: [] }, { runtimeId: SERVER, items: [request(SERVER, NOW)] }]);
  await answering;
  assert.equal(f.host(SERVER).inboxItems.length, 1);
  await actions.execute({ kind: "mark-done", itemIds: ["x"] });
  assert.deepEqual(f.marks, [[STUDIO, { kind: "mark-done", itemIds: ["x"] }]]);
  assert.deepEqual(errors, []);
});

test("a thread on another computer opens from the list, and is read only while it is on screen", async () => {
  const f = fixture();
  f.show(view(runtime(STUDIO, "Studio")));
  assert.equal(await f.store.openThread(STUDIO, "thread"), false, "its threads have not been read yet");
  await settle();
  assert.equal(await f.store.openThread(STUDIO, "missing"), false);
  assert.equal(f.store.snapshot().activeId, null);
  assert.equal(await f.store.openThread(STUDIO, "thread"), true);
  assert.equal(f.store.snapshot().activeId, STUDIO);
  const threads = f.host(STUDIO).content?.threads;
  assert.ok(threads);
  assert.equal(threads.snapshot().layout.focusedWorkspaceId, "project");
  const stop = threads.start();
  f.store.close();
  f.push([{ runtimeId: STUDIO, items: [outcome(STUDIO, NOW)] }]);
  await settle();
  assert.deepEqual(threads.snapshot().unreadThreadIds, ["thread"]);
  assert.deepEqual(f.marks, [], "the thread last open there is not on screen");
  f.store.open(STUDIO, "project");
  assert.deepEqual(f.marks, [[STUDIO, { kind: "mark-thread-read", conversationId: "thread" }]]);
  stop();
  f.show(view());
  assert.equal(f.pushes.size, 0, "a computer that left the account is no longer followed");
});

test("home lists another computer's threads and requests without mixing them with this one's workspaces", async () => {
  const f = fixture();
  f.show(view(runtime(STUDIO, "Studio")));
  await settle();
  f.push([{ runtimeId: STUDIO, items: [request(STUDIO, "2026-12-24T10:00:00.000Z")] }]);
  await settle();
  const host = f.host(STUDIO);
  assert.ok(host.content);
  const computer = itemComputer(host);
  const rows = homeThreadRows(host.content.threads.snapshot(), "visible", computer);
  assert.deepEqual(rows.map((row) => [row.key, row.computer?.name]), [[`${STUDIO}/thread`, "Studio"]]);
  const items = buildHomeFocusList({ rows: [], names: new Map([["project", "Here"]]), now: Date.parse(NOW),
    elsewhere: [{ computer, rows, names: new Map([["project", "There"]]), inbox: host.inboxItems }] }, [request("local", "2026-12-24T11:00:00.000Z")]);
  assert.deepEqual(items.map((item) => [item.id, item.workspaceId, item.computer?.name]), [[`${STUDIO}/request:ask`, undefined, "Studio"], ["request:ask", "project", undefined]]);
});

test("only another computer's threads open here", () => {
  const studio = { runtimeId: STUDIO, name: "Studio", online: true, ready: true };
  assert.equal(canOpenInboxItem(workflow, null), true);
  assert.equal(canOpenInboxItem(workflow, studio), false);
  assert.equal(canOpenInboxItem(outcome(STUDIO, NOW), studio), true);
  assert.equal(canOpenInboxItem(outcome(STUDIO, NOW), { ...studio, ready: false }), false);
});
