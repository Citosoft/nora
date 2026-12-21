import { NORA_MCP_SERVER } from "./catalog";
import type { NoraToolName } from "@shared/types/nora-tools/noraTools.types";

/** How runtimes name a Nora tool call: Claude qualifies it with the server, Codex reports the bare tool name and the server separately. */
export function noraToolName(label: string, server: string | undefined): string | null {
  const prefix = `mcp__${NORA_MCP_SERVER}__`;
  if (label.startsWith(prefix)) return label.slice(prefix.length);
  return server === NORA_MCP_SERVER ? label : null;
}

export function isNoraToolCall(name: NoraToolName, label: string, server: string | undefined): boolean {
  return noraToolName(label, server) === name;
}
