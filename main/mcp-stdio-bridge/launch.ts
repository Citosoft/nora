import path from "node:path";
import type { McpStdioBridgeLaunch, McpStdioBridgeTarget } from "@main/types/mcp-stdio-bridge/bridge.types";

export const MCP_BRIDGE_URL_ENV = "NORA_MCP_BRIDGE_URL";
export const MCP_BRIDGE_TOKEN_ENV = "NORA_MCP_BRIDGE_TOKEN";
/** The compiled bridge entry sits beside this module (dist/main/mcp-stdio-bridge/cli.js, inside the app archive when packaged). */
const BRIDGE_ENTRY = path.join(__dirname, "cli.js");

/**
 * Starts the bridge with Nora's own executable in Node mode, so it needs no separate Node install. Electron reads the entry
 * from inside the app archive in this mode. The target and token go in the environment so they stay out of argv.
 */
export function mcpStdioBridgeLaunch(target: McpStdioBridgeTarget, execPath: string = process.execPath): McpStdioBridgeLaunch {
  return { command: execPath, args: [BRIDGE_ENTRY],
    env: { ELECTRON_RUN_AS_NODE: "1", [MCP_BRIDGE_URL_ENV]: target.url, [MCP_BRIDGE_TOKEN_ENV]: target.token } };
}
