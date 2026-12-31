import assert from "node:assert/strict";
import test from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { createConnectorAuthPrompts } from "@main/connectors/authPrompts";
import { createConnectorService } from "@main/connectors/service";
import { registerConnectorAuthPromptIpc } from "@main/ipc/registerConnectorAuthPromptIpc";
import type { ConnectorAuthPromptIpcDeps } from "@main/types/connectors/authPromptIpc.types";
import type { ConnectorAuthPromptGatewayReply } from "@shared/ipc/types/connectorAuthPromptGateway.types";
import { FixtureSubscriber } from "../execution/gatewayFixture";
import { startFakeDualEraServer, type FakeDualEraServerOptions } from "./fakeDualEraServer";
import { storeFixture, until } from "./fixture";

const SUBJECT = { workspaceId: "w", botId: null as string | null };
const KEY = "calendar-key";
let ids = 0;
const nextId = () => `00000000-0000-4000-8000-${String(++ids).padStart(12, "0")}`;

/**
 * A handshake-era runtime (the MCP SDK client, as Claude, Codex and ACP agents connect today) calls Google-like Calendar tools
 * through Nora's gateway; the user answers in the thread through the same IPC the window uses.
 */
async function calendarThread(t: test.TestContext, { timeoutMs = 30_000, ...server }: Partial<FakeDualEraServerOptions> & { timeoutMs?: number } = {}) {
  const upstream = await startFakeDualEraServer({ headerValue: KEY, ...server });
  t.after(() => upstream.close());
  const { store } = storeFixture(t);
  let sequence = 0;
  const prompts = createConnectorAuthPrompts({ nextId: () => `prompt-${++sequence}`, now: () => new Date().toISOString(), timeoutMs, onChanged: () => {} });
  const service = createConnectorService({ store, openExternal: async () => assert.fail(), onChanged: () => {}, nextId, callbackPort: 0, authPrompts: prompts });
  t.after(() => service.close());
  let handler: Parameters<ConnectorAuthPromptIpcDeps["ipc"]["handle"]>[1] = async () => assert.fail();
  t.after(registerConnectorAuthPromptIpc({ prompts, connectors: service, isAllowedSender: () => true,
    ipc: { handle(_channel, registered) { handler = registered; }, removeHandler() {} } }));
  const answer = (input: object): Promise<ConnectorAuthPromptGatewayReply> => handler({ sender: new FixtureSubscriber(1) }, input);

  const [created] = await service.create({ name: "Google Calendar", url: upstream.url, auth: { kind: "header", name: "X-Api-Key", value: KEY } });
  assert.ok(created);
  await until(() => service.list().find((connector) => connector.id === created.id)?.status === "connected", "connected");
  const [endpoint] = await service.endpoints(SUBJECT, undefined, ["thread-1", "chat-1"]);
  assert.ok(endpoint);
  const runtime = new Client({ name: "runtime", version: "1.0.0" });
  t.after(() => runtime.close());
  await runtime.connect(new StreamableHTTPClientTransport(new URL(endpoint.url), { requestInit: { headers: { Authorization: `Bearer ${endpoint.token}` } } }));
  const deleteEvent = () => runtime.callTool({ name: "delete_event", arguments: { eventId: "e1" } });
  const textOf = (result: Awaited<ReturnType<typeof deleteEvent>>): string =>
    (result.content as { type: string; text?: string }[]).map((block) => block.text ?? "").join("");
  return { upstream, prompts, answer, runtime, deleteEvent, textOf };
}

test("a confirmation the server asks for appears in the thread and the accepted answer reaches the server", async (t) => {
  const { upstream, prompts, answer, deleteEvent, textOf } = await calendarThread(t);
  const call = deleteEvent();
  await until(() => prompts.pending().length === 1, "confirmation prompt");
  const [prompt] = prompts.pending();
  assert.ok(prompt?.confirmation);
  assert.deepEqual(prompt.conversationIds, ["thread-1", "chat-1"]);
  assert.equal(prompt.connectorName, "Google Calendar");
  const request = prompt.confirmation.request;
  assert.equal(request.title, "Delete \"Team standup\" on 31 Dec?");
  assert.equal(request.kind, "question");
  if (request.kind !== "question") return;
  assert.deepEqual(request.questions.map((question) => [question.id, question.options]), [["approval_choice", ["Delete", "Keep"]]]);
  assert.ok(Date.parse(prompt.confirmation.expiresAt) > Date.now());

  // An answer the server did not offer is refused at the boundary and the card stays open.
  const invalid = await answer({ kind: "confirm", promptId: prompt.id, response: { kind: "question", answers: { approval_choice: ["Maybe"] } } });
  assert.equal(invalid.ok, false);
  assert.equal(prompts.pending().length, 1);

  assert.deepEqual(await answer({ kind: "confirm", promptId: prompt.id, response: { kind: "question", answers: { approval_choice: ["Delete"] } } }), { ok: true, prompts: [] });
  const result = await call;
  assert.equal(textOf(result), "Deleted the event.");
  assert.equal(result.isError, undefined);

  assert.equal(upstream.legacyToolCalls, 0, "the runtime's own handshake-era call was never forwarded");
  const [first, retry] = upstream.modernCalls;
  assert.ok(first && retry);
  assert.equal(upstream.modernCalls.length, 2);
  assert.equal(first.headers["mcp-name"], "delete_event");
  assert.deepEqual((first.params._meta as Record<string, unknown>)["io.modelcontextprotocol/clientCapabilities"], { elicitation: { form: {}, url: {} } });
  assert.notEqual(retry.id, first.id);
  assert.equal(retry.params.requestState, "opaque-state-1");
  assert.deepEqual(retry.params.inputResponses, { approval: { action: "accept", content: { approval_choice: "approve" } } });
  assert.deepEqual(retry.params.arguments, { eventId: "e1" });
});

test("declining returns the user's answer to the server, which decides the outcome", async (t) => {
  const { upstream, prompts, answer, deleteEvent, textOf } = await calendarThread(t, { streamInputRequests: true });
  const call = deleteEvent();
  await until(() => prompts.pending().length === 1, "confirmation prompt");
  const [prompt] = prompts.pending();
  assert.ok(prompt);
  assert.equal((await answer({ kind: "decline", promptId: prompt.id })).ok, true);
  const result = await call;
  assert.equal(result.isError, true);
  assert.equal(textOf(result), "The user declined. The event was not deleted.");
  assert.deepEqual(upstream.modernCalls[1]?.params.inputResponses, { approval: { action: "decline" } });
});

test("cancelling is sent as cancel, and a server that asks again is not asked on the user's behalf", async (t) => {
  const { upstream, prompts, answer, deleteEvent, textOf } = await calendarThread(t);
  const call = deleteEvent();
  await until(() => prompts.pending().length === 1, "confirmation prompt");
  const [prompt] = prompts.pending();
  assert.ok(prompt);
  assert.equal((await answer({ kind: "cancel", promptId: prompt.id })).ok, true);
  const result = await call;
  assert.equal(result.isError, true);
  assert.match(textOf(result), /You did not confirm, so Google Calendar did not go ahead/);
  assert.deepEqual(upstream.modernCalls[1]?.params.inputResponses, { approval: { action: "cancel" } });
  assert.equal(upstream.modernCalls.length, 2);
  assert.deepEqual(prompts.pending(), []);
});

test("an unanswered confirmation lapses with a clear message and is never accepted", async (t) => {
  const { upstream, prompts, deleteEvent, textOf } = await calendarThread(t, { timeoutMs: 100 });
  const result = await deleteEvent();
  assert.equal(result.isError, true);
  assert.match(textOf(result), /confirmation was not answered in time, so this was not done/);
  assert.equal(upstream.modernCalls.length, 1, "nothing was retried after the lapse");
  assert.deepEqual(prompts.pending(), []);
});

test("calls the server needs no confirmation for complete without a prompt", async (t) => {
  const { upstream, prompts, runtime } = await calendarThread(t);
  const result = await runtime.callTool({ name: "list_events", arguments: {} });
  assert.deepEqual(result.content, [{ type: "text", text: "ran list_events" }]);
  assert.equal(upstream.modernCalls.length, 1);
  assert.deepEqual(prompts.pending(), []);
});
