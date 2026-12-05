import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { IncomingMessage, Server } from "node:http";
import type { AddressInfo } from "node:net";
import { PassThrough } from "node:stream";
import test from "node:test";
import type { TestContext } from "node:test";
import { z } from "zod";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { JSONRPCMessageSchema } from "@modelcontextprotocol/sdk/types.js";
import { runMcpStdioBridge } from "@main/mcp-stdio-bridge/bridge";
import { mcpStdioBridgeLaunch } from "@main/mcp-stdio-bridge/launch";

const TOKEN = "bridge-secret";

async function readBody(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.from(chunk));
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

/** A stateless streamable HTTP MCP server shaped like Nora's tool server: bearer auth, POST only, SSE responses. */
async function httpMcpServer(t: TestContext): Promise<{ url: string; protocolVersions: (string | undefined)[] }> {
  const protocolVersions: (string | undefined)[] = [];
  const server: Server = createServer((request, response) => {
    void (async () => {
      if (request.headers.authorization !== `Bearer ${TOKEN}`) { response.writeHead(401).end(); return; }
      if (request.method !== "POST") { response.writeHead(405).end(); return; }
      protocolVersions.push(request.headers["mcp-protocol-version"] as string | undefined);
      const mcp = new McpServer({ name: "fixture", version: "1.0.0" });
      mcp.registerTool("echo", { description: "Echo text", inputSchema: { text: z.string() } },
        async ({ text }) => ({ content: [{ type: "text", text: `echo:${text}` }] }));
      const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: false });
      response.on("close", () => { void transport.close(); void mcp.close(); });
      await mcp.connect(transport);
      await transport.handleRequest(request, response, await readBody(request));
    })().catch(() => { if (!response.headersSent) response.writeHead(500); response.end(); });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise<void>((resolve) => server.close(() => resolve())));
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/mcp`, protocolVersions };
}

test("the bridge process relays a stdio MCP client to the HTTP endpoint, authenticating from its environment", async (t) => {
  const { url, protocolVersions } = await httpMcpServer(t);
  // The same launch spec an ACP agent receives; under plain Node, ELECTRON_RUN_AS_NODE is ignored.
  const launch = mcpStdioBridgeLaunch({ url, token: TOKEN });
  const client = new Client({ name: "agent", version: "1.0.0" });
  await client.connect(new StdioClientTransport({ command: launch.command, args: launch.args, env: { ...launch.env } }));
  try {
    assert.deepEqual((await client.listTools()).tools.map((tool) => tool.name), ["echo"]);
    assert.deepEqual((await client.callTool({ name: "echo", arguments: { text: "hi" } })).content, [{ type: "text", text: "echo:hi" }]);
    assert.equal(protocolVersions[0], undefined, "initialize precedes any negotiated version");
    const negotiated = protocolVersions.slice(1);
    assert.ok(negotiated.length >= 2 && negotiated.every((version) => !!version && version === negotiated[0]),
      "later requests carry the negotiated protocol version");
  } finally { await client.close(); }
});

test("a request the endpoint cannot answer gets a JSON-RPC error instead of leaving the client waiting", async () => {
  const stdin = new PassThrough();
  const stdout = new PassThrough();
  const logs: string[] = [];
  // Port 9 (discard) on loopback refuses connections.
  const bridged = runMcpStdioBridge({ url: "http://127.0.0.1:9/mcp", token: TOKEN, stdin, stdout, log: (message) => logs.push(message) });
  const reply = new Promise<string>((resolve) => stdout.once("data", (chunk: Buffer) => resolve(chunk.toString("utf8"))));
  stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: 7, method: "tools/list", params: {} })}\n`);
  const message = JSONRPCMessageSchema.parse(JSON.parse(await reply));
  assert.ok("error" in message && "id" in message, "an error response");
  assert.equal(message.id, 7);
  assert.match(message.error.message, /Nora's MCP endpoint is unavailable/);
  assert.ok(logs.length > 0);
  stdin.end();
  await bridged;
});
