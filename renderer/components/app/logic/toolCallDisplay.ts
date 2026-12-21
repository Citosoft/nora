import { NORA_MCP_SERVER, NORA_TOOLS } from "@shared/nora-tools/catalog";
import { claudeMcpNameSegment, claudeMcpServerPrefix } from "@shared/providers/claudeMcpToolName";
import type { ToolActivity } from "@shared/types/conversation/contracts.types";
import type { McpServer } from "@shared/types/provider/mcp.types";
import type { NoraToolName } from "@shared/types/nora-tools/noraTools.types";
import type { ToolCallDisplay } from "@/components/app/types/nativeActivity.types";

const CLAUDE_QUALIFIED_TOOL = /^mcp__(.+?)__(.+)$/;
/** Claude.ai account connectors are named `claude.ai <App>`; the app name alone reads better beside its logo. */
const ACCOUNT_CONNECTOR_PREFIX = /^claude[._ ]ai[_ ]/i;

const sameName = (left: string, right: string): boolean => left.toLowerCase() === right.toLowerCase();
const startsWithName = (value: string, prefix: string): boolean => value.toLowerCase().startsWith(prefix.toLowerCase());

/** Claude reports `mcp__<sanitized server>__<tool>`; Codex and ACP report the bare tool with the server beside it. */
function connectorForTool({ label, details }: ToolActivity, servers: readonly McpServer[]): McpServer | undefined {
  const serverName = details?.app?.server ?? details?.detail;
  const reported = serverName ? servers.find(({ name }) => sameName(name, serverName)) : undefined;
  if (reported) return reported;
  // Prefer the server that lists this exact tool when several names share a prefix, then the longest prefix.
  const matches = servers.filter(({ name }) => startsWithName(label, claudeMcpServerPrefix(name)));
  return matches.find(({ name, tools }) => tools.some((tool) => sameName(label, `${claudeMcpServerPrefix(name)}${claudeMcpNameSegment(tool.name)}`)))
    ?? matches.sort((left, right) => right.name.length - left.name.length)[0];
}

/** `search_threads`, `searchThreads` and `search-threads` all read as "Search threads"; all-caps words such as `SQL` stay as they are. */
export function humanizeToolName(name: string): string {
  const words = name.split(/[\s_-]+|(?<=[a-z0-9])(?=[A-Z])/).filter(Boolean)
    .map((word) => /^[A-Z0-9]{2,}$/.test(word) ? word : word.toLowerCase());
  const [first, ...rest] = words;
  return first ? [first.charAt(0).toUpperCase() + first.slice(1), ...rest].join(" ") : name;
}

function connectorDisplayName(name: string): string {
  const app = name.replace(ACCOUNT_CONNECTOR_PREFIX, "");
  return app.includes(" ") ? app : app.replace(/_/g, " ");
}

/** Splits a call into its server and bare tool name, using the matched connector so server names containing `__` still split correctly. */
function splitToolCall({ label, details }: ToolActivity, connector: McpServer | undefined): { server?: string; tool: string } {
  if (connector) {
    const prefix = claudeMcpServerPrefix(connector.name);
    return { server: connector.name, tool: startsWithName(label, prefix) ? label.slice(prefix.length) : label };
  }
  const qualified = CLAUDE_QUALIFIED_TOOL.exec(label);
  if (qualified?.[1] && qualified[2]) return { server: qualified[1], tool: qualified[2] };
  const server = details?.app?.server ?? details?.detail;
  return server ? { server, tool: label } : { tool: label };
}

const isNoraTool = (tool: string): tool is NoraToolName => Object.hasOwn(NORA_TOOLS, tool);

/** Built-in tools keep their runtime name; connector tools read as "Gmail · Search threads", and Nora's own tools use their catalog title. */
export function toolCallDisplay(item: ToolActivity, servers: readonly McpServer[]): ToolCallDisplay {
  if (item.details?.category !== "integration") return { label: item.label };
  const connector = connectorForTool(item, servers);
  const { server, tool } = splitToolCall(item, connector);
  const noraTitle = server && sameName(server, NORA_MCP_SERVER) && isNoraTool(tool) ? NORA_TOOLS[tool].title : undefined;
  const label = noraTitle ?? (server ? `${connectorDisplayName(server)} · ${humanizeToolName(tool)}` : humanizeToolName(tool));
  return connector ? { label, connector } : { label };
}
