import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { isJSONRPCRequest, isJSONRPCResultResponse } from "@modelcontextprotocol/sdk/types.js";
import type { JSONRPCMessage, RequestId } from "@modelcontextprotocol/sdk/types.js";
import type { McpStdioBridgeOptions } from "@main/types/mcp-stdio-bridge/bridge.types";

/** JSON-RPC "internal error": the HTTP endpoint could not be reached, so the request has no answer to relay. */
const UNREACHABLE_CODE = -32603;

/**
 * Relays one stdio MCP client to a streamable HTTP MCP server, for runtimes that only start stdio MCP servers.
 * Resolves when the client closes stdin.
 */
export async function runMcpStdioBridge(options: McpStdioBridgeOptions): Promise<void> {
  const stdin = options.stdin ?? process.stdin;
  const log = options.log ?? ((message: string) => process.stderr.write(`${message}\n`));
  const stdio = new StdioServerTransport(stdin, options.stdout ?? process.stdout);
  const http = new StreamableHTTPClientTransport(new URL(options.url),
    { requestInit: { headers: { Authorization: `Bearer ${options.token}` } } });
  // The SDK client normally records the negotiated version; as a relay, the bridge reads it off the initialize result.
  const initializing = new Set<RequestId>();

  stdio.onmessage = (message) => {
    if (isJSONRPCRequest(message) && message.method === "initialize") initializing.add(message.id);
    // The transport has already reported the failure through onerror.
    http.send(message).catch((error: unknown) => {
      // A request the server never answered would leave the client waiting, so answer it with the failure.
      if (isJSONRPCRequest(message)) void stdio.send(unreachable(message.id, error)).catch(() => undefined);
    });
  };
  http.onmessage = (message) => {
    if (isJSONRPCResultResponse(message) && initializing.delete(message.id)) {
      const version = message.result.protocolVersion;
      if (typeof version === "string") http.setProtocolVersion(version);
    }
    stdio.send(message).catch((error: unknown) => log(`MCP bridge: ${describe(error)}`));
  };
  stdio.onerror = (error) => log(`MCP bridge: ${describe(error)}`);
  http.onerror = (error) => log(`MCP bridge: ${describe(error)}`);

  const closed = new Promise<void>((resolve) => {
    const close = (): void => { void Promise.allSettled([stdio.close(), http.close()]).then(() => resolve()); };
    // The SDK's stdio transport does not watch for end of input, which is how a stdio MCP client stops its server.
    stdin.once("end", close);
    stdin.once("close", close);
  });
  await http.start();
  await stdio.start();
  await closed;
}

function unreachable(id: RequestId, error: unknown): JSONRPCMessage {
  return { jsonrpc: "2.0", id, error: { code: UNREACHABLE_CODE, message: `Nora's MCP endpoint is unavailable: ${describe(error)}` } };
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
