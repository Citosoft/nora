import {
  connectorAuthPromptGatewayReplySchema,
  connectorAuthPromptGatewayRequestSchema,
  connectorAuthPromptsChannel
} from "@shared/connectors/authPrompt";
import type { ConnectorAuthPromptIpcDeps } from "@main/types/connectors/authPromptIpc.types";

/** A send decision identifies the pending draft. Message contents stay fixed in the waiting tool call. */
export function registerConnectorAuthPromptIpc(deps: ConnectorAuthPromptIpcDeps): () => void {
  deps.ipc.handle(connectorAuthPromptsChannel, async (event, input) => {
    if (!deps.isAllowedSender(event)) return { ok: false, message: "This window cannot answer connector requests" };
    const parsed = connectorAuthPromptGatewayRequestSchema.safeParse(input);
    if (!parsed.success) return { ok: false, message: "This connector request is not valid" };
    try {
      const request = parsed.data;
      if (request.kind === "decline") deps.prompts.settle(request.promptId, { kind: "declined" });
      else if (request.kind === "send-email") {
        if (!deps.prompts.get(request.promptId)?.mailDraft) return { ok: false, message: "This email draft is no longer waiting for approval." };
        deps.prompts.settle(request.promptId, { kind: "send-email" });
      } else if (request.kind === "authorize") {
        const prompt = deps.prompts.get(request.promptId);
        if (prompt && !prompt.mailDraft) await deps.connectors.signIn(prompt.connectorId);
      }
      return connectorAuthPromptGatewayReplySchema.parse({ ok: true, prompts: deps.prompts.pending() });
    } catch (error) {
      return { ok: false, message: error instanceof Error && error.message ? error.message : "The connector request could not be answered" };
    }
  });
  return () => { deps.ipc.removeHandler(connectorAuthPromptsChannel); };
}
