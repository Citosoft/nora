import { runMcpStdioBridge } from "./bridge";
import { MCP_BRIDGE_TOKEN_ENV, MCP_BRIDGE_URL_ENV } from "./launch";

/** Process entry for the stdio MCP bridge; a runtime starts it with the target in its environment (see mcpStdioBridgeLaunch). */
const url = process.env[MCP_BRIDGE_URL_ENV];
const token = process.env[MCP_BRIDGE_TOKEN_ENV];
if (!url || !token) {
  process.stderr.write(`MCP bridge: ${MCP_BRIDGE_URL_ENV} and ${MCP_BRIDGE_TOKEN_ENV} are required\n`);
  process.exit(2);
}
runMcpStdioBridge({ url, token }).then(() => process.exit(0), (error: unknown) => {
  process.stderr.write(`MCP bridge: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
});
