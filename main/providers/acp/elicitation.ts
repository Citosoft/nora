import type { CreateElicitationRequest } from "@agentclientprotocol/sdk";
import { mapMcpElicitation } from "@main/execution/mcpElicitation";
import type { MappedAcpElicitation } from "@main/types/execution/acp.types";

/**
 * Maps an ACP `elicitation/create` (`mode: "form"` or `"url"`) request onto Nora's native approval or question UI.
 * Delegates to the shared MCP elicitation mapper so Claude and ACP share identical form and URL behavior.
 */
export function mapAcpElicitation(request: CreateElicitationRequest, nativeId: string, label: string): MappedAcpElicitation | null {
  if (request.mode === "form" && "requestedSchema" in request && request.requestedSchema) {
    return mapMcpElicitation({
      mode: "form",
      message: request.message,
      requestedSchema: request.requestedSchema as unknown as Record<string, unknown>
    }, nativeId, label);
  }
  if (request.mode === "url" && "url" in request && typeof request.url === "string") {
    return mapMcpElicitation({
      mode: "url",
      message: request.message,
      url: request.url,
      ...("elicitationId" in request && typeof request.elicitationId === "string" ? { elicitationId: request.elicitationId } : {})
    }, nativeId, label);
  }
  return null;
}
