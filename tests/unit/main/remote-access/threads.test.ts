import { threadHostSchema } from "@shared/remote-access/threadHost";
import assert from "node:assert/strict";
import test from "node:test";
import { commandResponseSchema, runtimeApiErrorSchema, runtimeInfoSchema, threadReadResponseSchema, RUNTIME_ROUTES } from "@shared/remote-access/runtimeApi";
import type { ConversationCommand } from "@shared/types/conversation/contracts.types";
import type { ReadConversationResult } from "@shared/ipc/types/conversationGateway.types";
import { runtimeFixture } from "./runtimeFixture";

type Fixture = ReturnType<typeof runtimeFixture>;
type CreateCommand = Extract<ConversationCommand, { kind: "create" }>;

const provider = { kind: "codex" as const, instanceId: "account-a", model: "test-model", reasoning: null, permissionPolicy: "native-default" };
const create = (f: Fixture, extra: Partial<CreateCommand> = {}): CreateCommand => ({ kind: "create", commandId: "create", conversationId: "thread", title: "From the other desktop",
  parentId: null, provider, workspace: f.boot.workspaces[0].workspace, ...extra });
const submit = (runId: string): ConversationCommand => ({ kind: "submit", commandId: `submit-${runId}`, conversationId: "thread", runId, instruction: `private text ${runId}` });
const routed = { schemaVersion: 1, environmentId: "local" };
const execute = (f: Fixture, command: ConversationCommand, headers?: Record<string, string>) => f.request(RUNTIME_ROUTES.threadExecute, { ...routed, command }, headers);
const read = async (f: Fixture, request: object): Promise<ReadConversationResult> => {
  const response = await f.request(RUNTIME_ROUTES.threadRead, { ...routed, ...request });
  assert.equal(response.status, 200);
  return threadReadResponseSchema.parse(await response.json()).result;
};
const errorOf = async (response: Response) => ({ status: response.status, ...runtimeApiErrorSchema.parse(await response.json()).error });

test("thread control is advertised, and needs the owning account and an approved origin", async (t) => {
  const f = runtimeFixture(t);
  assert.ok(runtimeInfoSchema.parse(await (await f.request(RUNTIME_ROUTES.info)).json()).capabilities.includes("threads.control"));
  const bodies: [string, object][] = [[RUNTIME_ROUTES.threadExecute, { ...routed, command: create(f) }], [RUNTIME_ROUTES.threadRead, { ...routed, kind: "summaries" }]];
  for (const [path, body] of bodies) {
    assert.equal((await f.request(path, body, { Authorization: "" })).status, 401);
    assert.equal((await f.request(path, body, { Authorization: "Bearer invalid.token.signature" })).status, 401);
    assert.equal((await f.request(path, body, { Authorization: "Bearer other.token.signature" })).status, 403);
    assert.equal((await f.request(path, body, { Origin: "https://evil.example" })).status, 403);
    assert.equal((await f.request(path)).status, 404, "both routes are POST only");
  }
  f.disable();
  for (const [path, body] of bodies) assert.equal((await f.request(path, body)).status, 403);
  assert.equal(f.execution.store.summaries().length, 0);
});

test("another desktop can start, queue, edit, rename and stop work, and retries are safe", async (t) => {
  const f = runtimeFixture(t);
  const first = commandResponseSchema.parse(await (await execute(f, create(f))).json()).receipt;
  assert.deepEqual(commandResponseSchema.parse(await (await execute(f, create(f))).json()).receipt, first);
  for (const command of [submit("one"), submit("two"),
    { kind: "edit-queued", commandId: "edit", conversationId: "thread", runId: "two", instruction: "changed" },
    { kind: "rename", commandId: "rename", conversationId: "thread", title: "Renamed" }] satisfies ConversationCommand[]) {
    assert.equal((await execute(f, command)).status, 200, command.kind);
  }
  const header = await read(f, { kind: "header", conversationId: "thread" });
  assert.ok(header.kind === "header" && header.header);
  assert.equal(header.header.conversation.title, "Renamed");
  assert.equal(header.header.activeRuns.length, 1);
  assert.deepEqual(header.header.queuedRuns.map((run) => run.instruction), ["changed"]);
  assert.equal((await execute(f, { kind: "remove-queued", commandId: "remove", conversationId: "thread", runId: "two" })).status, 200);
  assert.equal((await execute(f, { kind: "interrupt", commandId: "stop", conversationId: "thread", runId: "one" })).status, 200);
  assert.deepEqual(f.audit.map((entry) => entry.action), ["create-conversation", "create-conversation", "send-message", "send-message", "control-thread",
    "update-conversation", "control-thread", "cancel-task"]);
  assert.ok(f.audit.every((entry) => entry.outcome === "accepted"));
  assert.equal(JSON.stringify(f.audit).includes("private text"), false);
});

test("reads return the desktop's own thread data", async (t) => {
  const f = runtimeFixture(t);
  await execute(f, create(f)); await execute(f, submit("one"));
  const summaries = await read(f, { kind: "summaries" });
  assert.ok(summaries.kind === "summaries" && summaries.summaries.length === 1);
  const history = await read(f, { kind: "history", conversationId: "thread", scope: "timeline" });
  assert.ok(history.kind === "history" && history.page.scope === "timeline" && history.page.items.length > 0);
  const events = await read(f, { kind: "events", after: 0 });
  assert.ok(events.kind === "events" && events.page.events.length > 0);
  assert.deepEqual(await read(f, { kind: "header", conversationId: "missing" }), { kind: "header", header: null });
  assert.equal((await f.request(RUNTIME_ROUTES.threadRead, { ...routed, kind: "events", after: 999_999 })).status, 410);
});

test("another desktop cannot reach extra folders, internal thread kinds, unknown models or another computer's threads", async (t) => {
  const f = runtimeFixture(t);
  const refused = async (command: ConversationCommand, status: number) => {
    const failure = await errorOf(await execute(f, command));
    assert.equal(failure.status, status, `${command.kind}: ${failure.message}`);
    assert.equal(f.audit.at(-1)?.outcome, "rejected");
  };
  await refused(create(f, { additionalDirectories: ["/etc"] }), 403);
  for (const source of [{ kind: "worker" }, { kind: "app", appId: null }, { kind: "workflow", projectId: "project", runId: "r", stageId: "s" }] satisfies CreateCommand["source"][]) {
    await refused(create(f, { source }), 403);
  }
  await refused(create(f, { provider: { ...provider, permissionPolicy: "unsupported" } }), 400);
  await refused(create(f, { provider: { ...provider, instanceId: "someone-else" } }), 503);
  await refused(create(f, { parentId: "missing" }), 404);
  await refused(submit("missing-thread"), 404);
  assert.equal(f.execution.store.summaries().length, 0);

  assert.equal((await execute(f, create(f))).status, 200);
  await refused({ kind: "set-additional-directories", commandId: "dirs", conversationId: "thread", additionalDirectories: ["/etc"] }, 403);
  await refused({ ...submit("switch"), kind: "submit", runId: "switch", instruction: "x", providerChange: { expected: provider, next: { ...provider, permissionPolicy: "unsupported" } } }, 400);

  const elsewhere = { schemaVersion: 1, environmentId: "another-computer" };
  assert.equal((await f.request(RUNTIME_ROUTES.threadExecute, { ...elsewhere, command: submit("one") })).status, 404);
  assert.equal((await f.request(RUNTIME_ROUTES.threadRead, { ...elsewhere, kind: "summaries" })).status, 404);
  assert.equal((await f.request(RUNTIME_ROUTES.threadRead, { ...routed, kind: "file", path: "/etc/passwd" })).status, 400);
});

test("a busy desktop window has its own request allowance, separate from the phone's", async (t) => {
  const f = runtimeFixture(t);
  const status = async (count: number, send: () => Promise<Response>) => { let last = 0; for (let index = 0; index < count; index++) last = (await send()).status; return last; };
  const readSummaries = () => f.request(RUNTIME_ROUTES.threadRead, { ...routed, kind: "summaries" });
  assert.equal(await status(480, readSummaries), 200);
  assert.equal(await status(1, readSummaries), 429);
  assert.equal(await status(120, () => f.request(RUNTIME_ROUTES.info)), 200);
  assert.equal(await status(1, () => f.request(RUNTIME_ROUTES.info)), 429);
});

test("another desktop reads the workspaces and providers it needs, without this computer's other settings", async (t) => {
  const f = runtimeFixture(t);
  f.boot.personalization = { ...f.boot.personalization, noraWelcomedAt: "2026-12-01T00:00:00.000Z", chatActivityClears: { chat: "2026-12-01T00:00:00.000Z" } };
  assert.equal((await f.request(RUNTIME_ROUTES.threadHost, undefined, { Authorization: "Bearer other.token.signature" })).status, 403);
  const host = threadHostSchema.strict().parse(await (await f.request(RUNTIME_ROUTES.threadHost)).json());
  assert.deepEqual(host.workspaces, f.boot.workspaces);
  assert.deepEqual(host.providers, f.boot.providers);
  assert.equal("noraWelcomedAt" in host.personalization, false);
  assert.deepEqual(host.personalization.chatActivityClears, f.boot.personalization.chatActivityClears, "activity cleared from a chat stays cleared on every desktop");
});
