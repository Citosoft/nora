/** Claude replaces characters outside `[A-Za-z0-9_-]` in MCP server and tool names, so `claude.ai Gmail` becomes `claude_ai_Gmail`. */
export const claudeMcpNameSegment = (value: string): string => value.replace(/[^A-Za-z0-9_-]/g, "_");

/** Claude names MCP tools `mcp__<server>__<tool>`. */
export function claudeMcpToolName(server: string, tool: string): string {
  return `${claudeMcpServerPrefix(server)}${claudeMcpNameSegment(tool)}`;
}

/** The prefix Claude puts on every tool of one server. */
export const claudeMcpServerPrefix = (server: string): string => `mcp__${claudeMcpNameSegment(server)}__`;
