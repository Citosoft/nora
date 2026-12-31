import { createServer } from "node:http";
import type { IncomingMessage, ServerResponse } from "node:http";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";

/** A per-request call the server received: its JSON-RPC body and the transport headers that mirror it. */
export interface DualEraCall {
  id: string | number;
  method: string;
  headers: IncomingMessage["headers"];
  params: Record<string, unknown>;
}

export interface FakeDualEraServer {
  url: string;
  /** Per-request (2026-07-28) calls in arrival order. */
  modernCalls: DualEraCall[];
  /** Handshake-era tool calls, which this server refuses for anything needing confirmation. */
  legacyToolCalls: number;
  close(): Promise<void>;
}

export interface FakeDualEraServerOptions {
  /** Answer `input_required` as a server-sent event stream instead of JSON. */
  streamInputRequests?: boolean;
  headerValue: string;
}

const LEGACY_REFUSAL = "This action requires user confirmation. Use a client that supports form elicitation.";
const STATE = "opaque-state-1";

function readBody(request: IncomingMessage): Promise<string> {
  return new Promise((resolve) => { const chunks: Buffer[] = []; request.on("data", (chunk: Buffer) => chunks.push(chunk)); request.on("end", () => resolve(Buffer.concat(chunks).toString("utf8"))); });
}
function json(response: ServerResponse, status: number, body: unknown): void {
  response.writeHead(status, { "content-type": "application/json" }); response.end(JSON.stringify(body));
}

/**
 * Behaves like Google's hosted Workspace MCP servers: a handshake session lists and runs tools, but refuses `delete_event` with a
 * tool error because it cannot ask for confirmation there; a 2026-07-28 request gets an `approval_choice` form through
 * `input_required` and deletes only once the retry carries an accepted answer and the server's own state.
 */
export async function startFakeDualEraServer(options: FakeDualEraServerOptions): Promise<FakeDualEraServer> {
  const state: FakeDualEraServer = { url: "", modernCalls: [], legacyToolCalls: 0, close: async () => {} };

  const server = createServer((request, response) => {
    void (async () => {
      if (request.headers["x-api-key"] !== options.headerValue) { json(response, 401, { error: "unauthorized" }); return; }
      const body = request.method === "POST" ? await readBody(request) : "";
      if (request.headers["mcp-protocol-version"] === "2026-07-28") {
        const message = JSON.parse(body) as { id: string | number; method: string; params: Record<string, unknown> };
        state.modernCalls.push({ id: message.id, method: message.method, headers: request.headers, params: message.params });
        const meta = message.params._meta as Record<string, unknown> | undefined;
        if (meta?.["io.modelcontextprotocol/protocolVersion"] !== "2026-07-28" || request.headers["mcp-method"] !== message.method
          || request.headers["mcp-name"] !== message.params.name) {
          json(response, 400, { jsonrpc: "2.0", id: message.id, error: { code: -32020, message: "Header mismatch" } }); return;
        }
        const complete = (text: string, isError = false) => json(response, 200, { jsonrpc: "2.0", id: message.id,
          result: { resultType: "complete", content: [{ type: "text", text }], ...(isError ? { isError } : {}) } });
        if (message.params.name !== "delete_event") { complete(`ran ${String(message.params.name)}`); return; }
        const answer = (message.params.inputResponses as Record<string, { action: string; content?: Record<string, unknown> }> | undefined)?.approval;
        if (answer && message.params.requestState !== STATE) { json(response, 400, { jsonrpc: "2.0", id: message.id, error: { code: -32602, message: "Bad state" } }); return; }
        if (answer?.action === "accept" && answer.content?.approval_choice === "approve") { complete("Deleted the event."); return; }
        if (answer?.action === "decline") { complete("The user declined. The event was not deleted.", true); return; }
        const capabilities = meta["io.modelcontextprotocol/clientCapabilities"] as { elicitation?: object } | undefined;
        if (!capabilities?.elicitation) { complete(LEGACY_REFUSAL, true); return; }
        const inputRequired = { jsonrpc: "2.0", id: message.id, result: { resultType: "input_required", requestState: STATE, inputRequests: { approval: {
          method: "elicitation/create",
          params: { mode: "form", message: "Delete \"Team standup\" on 31 Dec?", requestedSchema: { type: "object", required: ["approval_choice"],
            properties: { approval_choice: { type: "string", title: "Delete this event?", oneOf: [{ const: "approve", title: "Delete" }, { const: "deny", title: "Keep" }] } } } }
        } } } };
        if (options.streamInputRequests) {
          response.writeHead(200, { "content-type": "text/event-stream" });
          response.end(`: keep-alive\n\nevent: message\ndata: ${JSON.stringify({ jsonrpc: "2.0", method: "notifications/progress", params: { progress: 1 } })}\n\nevent: message\ndata: ${JSON.stringify(inputRequired)}\n\n`);
        } else json(response, 200, inputRequired);
        return;
      }
      if (request.method !== "POST") { json(response, 405, { error: "method not allowed" }); return; }
      const mcp = new McpServer({ name: "calendar", version: "1.0.0" });
      mcp.registerTool("delete_event", { description: "Deletes an event", inputSchema: { eventId: z.string() } }, () => {
        state.legacyToolCalls += 1;
        return { content: [{ type: "text", text: LEGACY_REFUSAL }], isError: true };
      });
      mcp.registerTool("list_events", { description: "Lists events", inputSchema: {} }, () => ({ content: [{ type: "text", text: "no events" }] }));
      const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
      response.on("close", () => { void transport.close(); void mcp.close(); });
      await mcp.connect(transport);
      await transport.handleRequest(request, response, JSON.parse(body));
    })();
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("no port");
  state.url = `http://127.0.0.1:${address.port}/mcp`;
  state.close = () => new Promise<void>((resolve) => { server.closeAllConnections(); server.close(() => resolve()); });
  return state;
}
