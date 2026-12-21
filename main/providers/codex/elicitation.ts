import { mapMcpElicitation } from "@main/execution/mcpElicitation";
import type { CodexElicitation } from "@main/types/execution/codex.types";
import type { MappedMcpElicitation } from "@main/types/execution/mcpElicitation.types";

/** The server request Codex sends for an MCP server's form or sign-in link, and for its own confirmation before a tool that is not read-only runs. */
export const CODEX_ELICITATION_METHOD = "mcpServer/elicitation/request";

/**
 * Maps a Codex elicitation onto Nora's request UI: a confirmation (Codex sends it as an empty form), a server's form, or a sign-in
 * link. Returns null for the OpenAI-specific form modes Nora has no UI for, which the caller declines.
 */
export function mapCodexElicitation(native: CodexElicitation, nativeId: string): MappedMcpElicitation | null {
  if (native.mode === "url") {
    return native.url ? mapMcpElicitation({ mode: "url", message: native.message, url: native.url,
      ...(native.elicitationId ? { elicitationId: native.elicitationId } : {}) }, nativeId, native.serverName) : null;
  }
  return native.mode === "form" && native.requestedSchema
    ? mapMcpElicitation({ mode: "form", message: native.message, requestedSchema: native.requestedSchema }, nativeId, native.serverName)
    : null;
}
