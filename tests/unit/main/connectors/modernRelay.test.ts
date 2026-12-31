import assert from "node:assert/strict";
import test from "node:test";
import { encodeHeaderValue, modernRequest, relayableCall } from "@main/connectors/modern/protocol";
import { relayModernCall } from "@main/connectors/modern/relay";
import { parseRpcRequest } from "@main/connectors/signedOutSession";
import type { ConnectorConfirmationOutcome } from "@main/types/connectors/authPrompt.types";
import type { ModernRelayDeps, ModernUpstreamRequest, RelayableCall } from "@main/types/connectors/modernRelay.types";

const call = (method = "tools/call", params: Record<string, unknown> = { name: "delete_event", arguments: { eventId: "e1" } }) =>
  parseRpcRequest(Buffer.from(JSON.stringify({ jsonrpc: "2.0", id: 7, method, params })));
const relayable = (): RelayableCall => {
  const found = relayableCall(call(), "2025-06-18", []);
  assert.ok(found);
  return found;
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const inputRequired = (id: unknown, extra: object = {}) => json({ jsonrpc: "2.0", id, result: { resultType: "input_required", requestState: "s1",
  inputRequests: { ok: { method: "elicitation/create", params: { mode: "form", message: "Delete it?", requestedSchema: { type: "object", properties: {} } } } }, ...extra } });

function deps(responses: Array<(request: ModernUpstreamRequest) => Response | null>, outcomes: ConnectorConfirmationOutcome[] = []) {
  const sent: ModernUpstreamRequest[] = [];
  const asked: string[] = [];
  const relay: ModernRelayDeps = {
    connectorName: "Google Calendar",
    post: async (request) => { sent.push(request); const next = responses.shift(); assert.ok(next, "unexpected request"); return next(request); },
    confirm: async (input) => { asked.push(input.message ?? ""); const next = outcomes.shift(); assert.ok(next, "unexpected prompt"); return next; }
  };
  return { relay, sent, asked, bodyOf: (index: number) => JSON.parse(sent[index]?.body ?? "{}") as { id: unknown; params: Record<string, unknown> } };
}
const idOf = (request: ModernUpstreamRequest): unknown => (JSON.parse(request.body) as { id: unknown }).id;

test("only single calls a server may confirm, from runtimes speaking a handshake-era version, are relayed", () => {
  assert.ok(relayableCall(call(), undefined, []));
  assert.ok(relayableCall(call("resources/read", { uri: "cal://e1" }), "2025-11-25", []));
  assert.equal(relayableCall(call(), "2026-07-28", []), null);
  assert.equal(relayableCall(call("tools/call", { name: "x", _meta: { "io.modelcontextprotocol/protocolVersion": "2026-07-28" } }), undefined, []), null);
  assert.equal(relayableCall(call("tools/list", {}), undefined, []), null);
  assert.equal(relayableCall(parseRpcRequest(Buffer.from(JSON.stringify([{ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "x" } }]))), undefined, []), null);
  assert.equal(relayableCall(parseRpcRequest(Buffer.from(JSON.stringify({ jsonrpc: "2.0", method: "tools/call", params: { name: "x" } }))), undefined, []), null);
});

test("requests carry per-request metadata and mirror names and x-mcp-header parameters into headers", () => {
  const tool = { name: "query", inputSchema: { type: "object", properties: {
    region: { type: "string", "x-mcp-header": "Region" },
    options: { type: "object", properties: { dry: { type: "boolean", "x-mcp-header": "Dry" } } } } } };
  const found = relayableCall(call("tools/call", { name: "query", arguments: { region: "Zürich", options: { dry: true } }, _meta: { progressToken: 3 } }), undefined, [tool]);
  assert.ok(found);
  const request = modernRequest(found, { id: "retry", inputResponses: { a: { action: "accept" } }, requestState: "s" });
  assert.equal(request.headers["mcp-protocol-version"], "2026-07-28");
  assert.equal(request.headers["mcp-method"], "tools/call");
  assert.equal(request.headers["mcp-name"], "query");
  assert.equal(request.headers["mcp-param-region"], `=?base64?${Buffer.from("Zürich").toString("base64")}?=`);
  assert.equal(request.headers["mcp-param-dry"], "true");
  const body = JSON.parse(request.body) as { id: string; params: Record<string, unknown> };
  assert.equal(body.id, "retry");
  assert.deepEqual(body.params._meta, { progressToken: 3, "io.modelcontextprotocol/protocolVersion": "2026-07-28",
    "io.modelcontextprotocol/clientInfo": { name: "nora-gateway", version: "1.0.0" },
    "io.modelcontextprotocol/clientCapabilities": { elicitation: { form: {}, url: {} } } });
  assert.deepEqual(body.params.inputResponses, { a: { action: "accept" } });
  assert.equal(body.params.requestState, "s");
  assert.equal(encodeHeaderValue("plain_name"), "plain_name");
  assert.equal(encodeHeaderValue(" padded "), `=?base64?${Buffer.from(" padded ").toString("base64")}?=`);
  assert.equal(encodeHeaderValue("=?base64?x?="), `=?base64?${Buffer.from("=?base64?x?=").toString("base64")}?=`);
});

test("an accepted confirmation is retried with a new id, the answers and the server's state; the runtime sees its own id", async () => {
  const { relay, sent, asked, bodyOf } = deps([
    (request) => inputRequired(idOf(request)),
    (request) => json({ jsonrpc: "2.0", id: idOf(request), result: { resultType: "complete", content: [{ type: "text", text: "done" }] } })
  ], [{ kind: "answered", result: { action: "accept", content: {} } }]);
  const outcome = await relayModernCall(relayable(), relay, new AbortController().signal);
  assert.deepEqual(outcome, { kind: "reply", body: { jsonrpc: "2.0", id: 7, result: { content: [{ type: "text", text: "done" }] } } });
  assert.deepEqual(asked, ["Delete it?"]);
  assert.equal(sent.length, 2);
  assert.equal(bodyOf(0).id, 7);
  assert.notEqual(bodyOf(1).id, 7);
  assert.deepEqual(bodyOf(1).params.inputResponses, { ok: { action: "accept", content: {} } });
  assert.equal(bodyOf(1).params.requestState, "s1");
});

test("input requests sent as a server-sent event stream are read past notifications and comments", async () => {
  const stream = (id: unknown) => new Response(`: ping\n\ndata: {"jsonrpc":"2.0","method":"notifications/progress","params":{}}\n\nevent: message\ndata: ${JSON.stringify({ jsonrpc: "2.0", id, result: { resultType: "complete", content: [] } })}\n\n`,
    { headers: { "content-type": "text/event-stream" } });
  const { relay } = deps([(request) => stream(idOf(request))]);
  assert.deepEqual(await relayModernCall(relayable(), relay, new AbortController().signal), { kind: "reply", body: { jsonrpc: "2.0", id: 7, result: { content: [] } } });
});

test("handshake-era servers fall back to the runtime's own request; per-request errors are told apart", async () => {
  const signal = new AbortController().signal;
  const once = (response: Response) => deps([() => response]).relay;
  assert.deepEqual(await relayModernCall(relayable(), once(json({ jsonrpc: "2.0", id: null, error: { code: -32000, message: "Bad Request: No valid session ID provided" } }, 400)), signal),
    { kind: "legacy", remember: true });
  assert.deepEqual(await relayModernCall(relayable(), once(new Response("", { status: 405 })), signal), { kind: "legacy", remember: true });
  assert.deepEqual(await relayModernCall(relayable(), once(json({ jsonrpc: "2.0", id: 7, error: { code: -32022, message: "Unsupported", data: { supported: ["2027-01-01"] } } }, 400)), signal),
    { kind: "legacy", remember: true });
  assert.deepEqual(await relayModernCall(relayable(), once(json({ jsonrpc: "2.0", id: 7, error: { code: -32020, message: "Header mismatch" } }, 400)), signal),
    { kind: "legacy", remember: false });
  assert.deepEqual(await relayModernCall(relayable(), once(json({ jsonrpc: "2.0", id: 7, error: { code: -32602, message: "Unknown tool" } })), signal),
    { kind: "reply", body: { jsonrpc: "2.0", id: 7, error: { code: -32602, message: "Unknown tool" } } });
  assert.deepEqual(await relayModernCall(relayable(), deps([() => null]).relay, signal), { kind: "needs-auth" });
  const unauthorized = new Response("", { status: 401 });
  assert.deepEqual(await relayModernCall(relayable(), once(unauthorized), signal), { kind: "upstream", response: unauthorized });
});

test("a lapse or a call with no thread to ask in ends with an explanation and is never retried", async () => {
  const signal = new AbortController().signal;
  for (const [outcome, text] of [
    [{ kind: "unanswered" }, /not answered in time/],
    [{ kind: "unavailable" }, /can only be shown in a thread/]
  ] as const) {
    const { relay, sent } = deps([(request) => inputRequired(idOf(request))], [outcome]);
    const result = await relayModernCall(relayable(), relay, signal);
    assert.equal(sent.length, 1);
    assert.equal(result.kind, "reply");
    if (result.kind !== "reply" || !("result" in result.body)) return assert.fail("expected a tool result");
    assert.equal(result.body.result.isError, true);
    assert.match(JSON.stringify(result.body.result.content), text);
  }
});

test("a runtime that gives up while the prompt is open aborts the call", async () => {
  const controller = new AbortController();
  const { relay } = deps([(request) => inputRequired(idOf(request))], [{ kind: "unanswered" }]);
  relay.confirm = async () => { controller.abort(); return { kind: "unanswered" }; };
  await assert.rejects(relayModernCall(relayable(), relay, controller.signal), { name: "AbortError" });
});

test("input Nora cannot show is not answered for the user, and a server that keeps asking is stopped", async () => {
  const sampling = (id: unknown) => json({ jsonrpc: "2.0", id, result: { resultType: "input_required", inputRequests: { s: { method: "sampling/createMessage", params: {} } } } });
  const unsupported = deps([(request) => sampling(idOf(request))]);
  const result = await relayModernCall(relayable(), unsupported.relay, new AbortController().signal);
  assert.match(JSON.stringify(result), /asked for input Nora cannot show/);

  const accept: ConnectorConfirmationOutcome = { kind: "answered", result: { action: "accept", content: {} } };
  const looping = deps(Array.from({ length: 4 }, () => (request: ModernUpstreamRequest) => inputRequired(idOf(request))), [accept, accept, accept, accept]);
  assert.match(JSON.stringify(await relayModernCall(relayable(), looping.relay, new AbortController().signal)), /kept asking for confirmation/);
  assert.equal(looping.sent.length, 4);
});
