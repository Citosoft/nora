import type { ToolActivity } from "@shared/types/conversation/contracts.types";
import type { UsageToolIdentity } from "@main/types/org-server/usage.types";

const IDENTIFIER = /^[A-Za-z0-9_.-]{1,80}$/;
const CLAUDE_MCP_TOOL = /^mcp__([^_]+(?:_[^_]+)*)__(.+)$/;

/**
 * Names a tool call for a usage record. Connector tools become `server.tool` when the runtime reports both as plain
 * identifiers (Claude's `mcp__server__tool`, Codex's server detail). Everything else is named by its category only,
 * because some runtimes label commands, fetches and file edits with the command text, URL or path itself.
 */
export function usageToolIdentity(item: ToolActivity): UsageToolIdentity {
  const category = item.details?.category ?? "other";
  if (category !== "integration") return { name: category, category };
  const claude = CLAUDE_MCP_TOOL.exec(item.label);
  const [server, tool] = claude ? [claude[1], claude[2]] : [item.details?.detail, item.label];
  if (server && tool && IDENTIFIER.test(server) && IDENTIFIER.test(tool)) return { name: `${server}.${tool}`, category };
  return { name: category, category };
}
