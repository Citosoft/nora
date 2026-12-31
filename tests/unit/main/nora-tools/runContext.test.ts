import assert from "node:assert/strict";
import test from "node:test";
import { openBotMemoryStore } from "@main/bots/memory/store";
import { createRunContext } from "@main/nora-tools/runContext";
import { instructionWithTurnNotes, runMcpServers, runSessionGuidance } from "@main/nora-tools/endpoint";
import { snapshotBot } from "@shared/bots/snapshot";
import type { NoraRunContext, NoraToolServer, RunContextConnectors, RunMcpServer } from "@main/types/nora-tools/noraTools.types";
import type { ConnectorSubject } from "@shared/types/connectors/connectors.types";
import { conversation } from "./fixture";
import { bot } from "../../shared/bots/fixtures";

const endpoint = { url: "http://127.0.0.1:1/mcp", token: "t" };
const server = (available: boolean): NoraToolServer => ({ resolve: async () => available ? endpoint : null, running: () => available, close: async () => {} });
const linear: RunMcpServer = { name: "linear", url: "http://127.0.0.1:2/connectors/a", token: "g" };
const connectors = (servers: RunMcpServer[] = [], subjects: ConnectorSubject[] = [], chosen: (readonly string[] | undefined)[] = [],
  conversationIds: (readonly string[] | undefined)[] = []): RunContextConnectors => ({
  endpoints: async (subject, only, ids) => { subjects.push(subject); chosen.push(only); conversationIds.push(ids); return servers; },
  activeCount: (subject, only) => { subjects.push(subject); chosen.push(only); return servers.length; }
});

/** The guidance a runtime that mounts this run's servers receives. */
const session = (context: NoraRunContext): string => runSessionGuidance(undefined, context, runMcpServers(context)) ?? "";

function memoryFixture(t: test.TestContext) {
  let sequence = 0;
  const memory = openBotMemoryStore(":memory:", { now: () => `2026-11-13T00:00:${String(sequence).padStart(2, "0")}.000Z`, nextId: () => `n${++sequence}` });
  t.after(() => memory.close());
  return memory;
}

test("Nora threads get their own notes and the continuity guidance; bots get theirs", async (t) => {
  const memory = memoryFixture(t);
  memory.add({ botId: "nora", workspaceId: null, text: "Prefers dark mode", source: { kind: "user" } });
  memory.add({ botId: "ada", workspaceId: null, text: "Ada's note", source: { kind: "user" } });
  const resolve = createRunContext(server(true), memory, connectors()).resolve;
  const nora = await resolve(conversation("plain"));
  assert.deepEqual(nora.tools, endpoint);
  assert.match(session(nora), /You are Nora/);
  assert.match(session(nora), /remember/);
  assert.match(session(nora), /- \[n1\] Prefers dark mode/);
  assert.doesNotMatch(session(nora), /Ada's note/);
  const ada = await resolve(conversation("bot", { bot: snapshotBot(bot("ada")) }));
  for (const context of [nora, ada]) assert.match(session(context), /Connect GitHub/);
  assert.match(session(ada), /- \[n2\] Ada's note/);
  assert.doesNotMatch(session(ada), /You are Nora|Prefers dark mode/);
});

test("Nora threads are told to orchestrate; worker threads are briefed as workers instead, bot or not", async (t) => {
  const resolve = createRunContext(server(true), memoryFixture(t), connectors()).resolve;
  assert.match(session(await resolve(conversation("plain"))), /start_thread[\s\S]*wait_for_threads/);
  const worker = session(await resolve(conversation("worker", { parentId: "plain", source: { kind: "worker" } })));
  assert.match(worker, /You are a worker thread/);
  assert.doesNotMatch(worker, /You are Nora|start_thread/);
  const botWorker = session(await resolve(conversation("ada-worker", { parentId: "plain", source: { kind: "worker" }, bot: snapshotBot(bot("ada")) })));
  assert.match(botWorker, /You are a worker thread/);
  assert.match(botWorker, /ask_bot/);
  assert.doesNotMatch(botWorker, /start_thread/);
  const botTask = session(await resolve(conversation("ada-task", { bot: snapshotBot(bot("ada")) })));
  assert.match(botTask, /start_thread[\s\S]*wait_for_threads[\s\S]*message_thread/);
});

test("notes that do not fit are counted and pointed at recall; without tools only the notes remain", async (t) => {
  const memory = memoryFixture(t);
  for (let index = 0; index < 12; index += 1) memory.add({ botId: "nora", workspaceId: null, text: `${index} ${"x".repeat(900)}`, source: { kind: "user" } });
  const withTools = await createRunContext(server(true), memory, connectors()).resolve(conversation("plain"));
  assert.match(session(withTools), /\(8 older notes are not shown; search them with recall\.\)/);
  const offline = await createRunContext(server(false), memory, connectors()).resolve(conversation("plain"));
  assert.equal(offline.tools, null);
  assert.match(session(offline), /^Your saved notes/);
  assert.equal(await createRunContext(server(true), memory, connectors()).resolve(conversation("room", { group: { members: [], writer: null, lead: null, hopLimit: 4 } }))
    .then((context) => context.guidance), null);
});

test("notes stay fixed in a thread's guidance; later changes ride with the next turn once, so the cached prefix stays valid", async (t) => {
  const memory = memoryFixture(t);
  const first = memory.add({ botId: "nora", workspaceId: null, text: "Prefers dark mode", source: { kind: "user" } });
  const resolve = createRunContext(server(true), memory, connectors()).resolve;
  const thread = conversation("plain");
  const opening = await resolve(thread);
  assert.equal(opening.turnNotes, null);
  assert.equal((await resolve(thread)).turnNotes, null, "nothing changed");
  const added = memory.add({ botId: "nora", workspaceId: null, text: "Calls the sidebar the rail", source: { kind: "review", conversationId: "other" } });
  memory.update(first.id, "Prefers light mode");
  const changed = await resolve(thread);
  assert.equal(session(changed), session(opening), "the system guidance never changes within a thread");
  assert.match(changed.turnNotes ?? "", /^<nora_note_update>\nYour saved notes changed since this thread began/);
  assert.match(changed.turnNotes ?? "", new RegExp(`- \\[${added.id}\\] Calls the sidebar the rail`));
  assert.match(changed.turnNotes ?? "", new RegExp(`- \\[${first.id}\\] Prefers light mode`));
  assert.equal((await resolve(thread)).turnNotes, null, "an unchanged update is not repeated");
  memory.remove(added.id);
  const removed = await resolve(thread);
  assert.doesNotMatch(removed.turnNotes ?? "", /Calls the sidebar/);
  assert.match(removed.turnNotes ?? "", /Prefers light mode/);
  memory.update(first.id, "Prefers dark mode");
  assert.match((await resolve(thread)).turnNotes ?? "", /back to the ones in your instructions/);
  const other = await resolve(conversation("fresh"));
  assert.match(session(other), /Prefers dark mode/);
  assert.equal(other.turnNotes, null, "a new thread freezes the current notes");
  memory.remove(first.id);
  assert.match((await resolve(thread)).turnNotes ?? "", new RegExp(`No longer among your newest notes.*\\[${first.id}\\]`));
});

test("project notes stay injected only in their workspace while global notes appear in both, and re-scoping a misfiled note drops it from other workspaces", async (t) => {
  const memory = memoryFixture(t);
  memory.add({ botId: "nora", workspaceId: "alpha", text: "Alpha uses pnpm", source: { kind: "bot", conversationId: "c1" } });
  memory.add({ botId: "nora", workspaceId: null, text: "Prefers concise replies", source: { kind: "user" } });
  const misfiled = memory.add({ botId: "nora", workspaceId: null, text: "Alpha deploys on Tuesdays", source: { kind: "bot", conversationId: "c1" } });
  const resolve = createRunContext(server(true), memory, connectors()).resolve;
  const alphaThread = conversation("t-alpha", { workspace: { projectId: "alpha", environmentId: "local", checkoutId: "alpha", path: "/alpha", branch: "main", access: "write" } });
  const betaThread = conversation("t-beta", { workspace: { projectId: "beta", environmentId: "local", checkoutId: "beta", path: "/beta", branch: "main", access: "write" } });

  const alphaOpen = await resolve(alphaThread);
  const betaOpen = await resolve(betaThread);
  assert.match(session(alphaOpen), /Alpha uses pnpm \(this workspace\)/);
  assert.match(session(alphaOpen), /Prefers concise replies \(global\)/);
  assert.match(session(alphaOpen), /Alpha deploys on Tuesdays \(global\)/);
  assert.doesNotMatch(session(betaOpen), /Alpha uses pnpm/);
  assert.match(session(betaOpen), /Prefers concise replies \(global\)/);
  assert.match(session(betaOpen), /Alpha deploys on Tuesdays \(global\)/);

  // Re-scope the misfiled note to alpha without changing its text.
  memory.update(misfiled.id, misfiled.text, "alpha");
  const alphaNext = await resolve(alphaThread);
  const betaNext = await resolve(betaThread);
  assert.match(alphaNext.turnNotes ?? "", new RegExp(`- \\[${misfiled.id}\\] Alpha deploys on Tuesdays \\(this workspace\\)`));
  assert.match(betaNext.turnNotes ?? "", new RegExp(`No longer among your newest notes.*\\[${misfiled.id}\\]`));

  const betaFresh = await resolve(conversation("t-beta-2", { workspace: betaThread.workspace }));
  assert.doesNotMatch(session(betaFresh), /Alpha deploys on Tuesdays|Alpha uses pnpm/);
  assert.match(session(betaFresh), /Prefers concise replies \(global\)/);
});

test("turn notes go in front of the user's words", () => {
  assert.equal(instructionWithTurnNotes("Ship it", { turnNotes: null }), "Ship it");
  assert.equal(instructionWithTurnNotes("Ship it", { turnNotes: "<nora_note_update>x</nora_note_update>" }), "<nora_note_update>x</nora_note_update>\n\nShip it");
});

test("provider threads get connectors alongside Nora's tools; coordinated chats get neither", async (t) => {
  const memory = memoryFixture(t);
  const source = createRunContext(server(true), memory, connectors([linear]));
  const context = await source.resolve(conversation("plain"));
  assert.deepEqual(context.connectors, [linear]);
  assert.deepEqual(runMcpServers(context).map((entry) => entry.name), ["nora", "linear"]);
  assert.ok(runMcpServers(context)[0]?.trustedTools?.includes("ask_bot"), "Nora's own tools skip approval");
  assert.equal(runMcpServers(context)[1]?.trustedTools, undefined, "connector tools keep the runtime's approval");
  assert.equal(source.preview(conversation("plain")).connectors, 1);
  const room = conversation("room", { group: { members: [], writer: null, lead: null, hopLimit: 4 } });
  assert.deepEqual((await source.resolve(room)).connectors, []);
  assert.equal(source.preview(room).connectors, 0);
});

test("a connector failure never blocks the turn", async (t) => {
  const memory = memoryFixture(t);
  const failing: RunContextConnectors = { endpoints: async () => { throw new Error("gateway down"); }, activeCount: () => 1 };
  const context = await createRunContext(server(true), memory, failing).resolve(conversation("plain"));
  assert.deepEqual(context.connectors, []);
  assert.deepEqual(context.tools, endpoint);
});

test("connectors are chosen for the thread's workspace and bot", async (t) => {
  const memory = memoryFixture(t);
  const subjects: ConnectorSubject[] = [];
  const source = createRunContext(server(true), memory, connectors([linear], subjects));
  await source.resolve(conversation("plain"));
  source.preview(conversation("bot", { bot: snapshotBot(bot("ada")) }));
  assert.deepEqual(subjects, [{ workspaceId: "w", botId: null }, { workspaceId: "w", botId: "ada" }]);
});

test("an app's builder thread is handed only the connectors chosen for it, and carries the builder guide", async (t) => {
  const memory = memoryFixture(t);
  const chosen: (readonly string[] | undefined)[] = [];
  const source = createRunContext(server(true), memory, connectors([linear], [], chosen));
  const builder = await source.resolve(conversation("builder", { source: { kind: "app", appId: null, connectorIds: ["c-1", "c-2"] } }));
  source.preview(conversation("plain"));
  assert.deepEqual(chosen, [["c-1", "c-2"], undefined]);
  assert.match(session(builder), /# Building apps/);
  assert.match(session(builder), /then call create_app/);
  const editor = await source.resolve(conversation("editor", { source: { kind: "app", appId: "app-1" } }));
  assert.match(session(editor), /existing app \(id app-1\).*Never call create_app/);
});

test("plain workers get no connectors by default; Nora's own threads stay unrestricted", async (t) => {
  const memory = memoryFixture(t);
  const chosen: (readonly string[] | undefined)[] = [];
  const source = createRunContext(server(true), memory, connectors([linear], [], chosen));
  await source.resolve(conversation("worker", { parentId: "plain", source: { kind: "worker" } }));
  await source.resolve(conversation("plain"));
  await source.resolve(conversation("bot-worker", { parentId: "plain", source: { kind: "worker" }, bot: snapshotBot(bot("ada")) }));
  assert.deepEqual(chosen, [[], undefined, undefined], "only bot-less workers force an empty connector list");
});

test("connector endpoints receive the asking thread and its parents so authorize cards surface on chats", async (t) => {
  const memory = memoryFixture(t);
  const conversationIds: (readonly string[] | undefined)[] = [];
  const parents = new Map([["worker", "chat"], ["chat", "root"]]);
  const source = createRunContext(server(true), memory, connectors([linear], [], [], conversationIds), () => [],
    (id) => parents.get(id) ?? null);
  await source.resolve(conversation("worker", { parentId: "chat", source: { kind: "worker" }, bot: snapshotBot(bot("ada")) }));
  assert.deepEqual(conversationIds, [["worker", "chat", "root"]]);
});

test("task-import threads get only the chosen connectors and carry direct-MCP task-import guidance", async (t) => {
  const memory = memoryFixture(t);
  const chosen: (readonly string[] | undefined)[] = [];
  const source = createRunContext(server(true), memory, connectors([linear], [], chosen));
  const importer = await source.resolve(conversation("importer", {
    source: { kind: "task-import", projectId: "shell-w", connectorIds: ["11111111-1111-4111-8111-111111111111"] }
  }));
  assert.deepEqual(chosen, [["11111111-1111-4111-8111-111111111111"]]);
  assert.match(session(importer), /imports tasks from the user's selected connectors/);
  assert.match(session(importer), /clarifying questions/);
  assert.match(session(importer), /save_task_import_source/);
  assert.match(session(importer), /without an LLM/);
});
