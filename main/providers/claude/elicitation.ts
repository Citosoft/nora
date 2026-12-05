import { randomUUID } from "node:crypto";
import type { ElicitationRequest, ElicitationResult } from "@anthropic-ai/claude-agent-sdk";
import { mapMcpElicitation } from "@main/execution/mcpElicitation";
import type { ClaudeOpenInput } from "@main/types/execution/claude.types";
import type { McpElicitationInput } from "@main/types/execution/mcpElicitation.types";

function toMcpElicitationInput(request: ElicitationRequest): McpElicitationInput | null {
  const mode = request.mode ?? (request.url ? "url" : "form");
  if (mode === "url") {
    if (!request.url) return null;
    return {
      mode: "url",
      url: request.url,
      message: request.message,
      ...(request.title ? { title: request.title } : {}),
      ...(request.description ? { description: request.description } : {}),
      ...(request.elicitationId ? { elicitationId: request.elicitationId } : {})
    };
  }
  return {
    mode: "form",
    message: request.message,
    requestedSchema: request.requestedSchema ?? { type: "object", properties: {} },
    ...(request.title ? { title: request.title } : {}),
    ...(request.description ? { description: request.description } : {})
  };
}

/**
 * Handles a Claude Agent SDK `onElicitation` callback by mapping the MCP form or URL request onto Nora's native
 * request UI and converting the user's answer back into an MCP `ElicitationResult`.
 */
export async function handleClaudeElicitation(
  request: ElicitationRequest,
  signal: AbortSignal,
  onRequest: ClaudeOpenInput["onRequest"],
  nextId: () => string = randomUUID
): Promise<ElicitationResult> {
  if (signal.aborted) return { action: "cancel" };
  const input = toMcpElicitationInput(request);
  if (!input) return { action: "decline" };
  const nativeId = request.elicitationId ? `elicitation:${request.elicitationId}` : `elicitation:${request.serverName}:${nextId()}`;
  const label = request.displayName?.trim() || request.serverName?.trim() || "MCP server";
  const mapped = mapMcpElicitation(input, nativeId, label);
  if (!mapped) return { action: "decline" };
  try {
    const response = await onRequest({ ...mapped.details, signal });
    return mapped.toResponse(response);
  } catch {
    return signal.aborted ? { action: "cancel" } : { action: "decline" };
  }
}
