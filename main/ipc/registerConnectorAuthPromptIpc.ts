import {
  connectorAuthPromptGatewayReplySchema,
  connectorAuthPromptGatewayRequestSchema,
  connectorAuthPromptsChannel
} from "@shared/connectors/authPrompt";
import { confirmationResponseProblem } from "@shared/connectors/confirmationResponse";
import { isSignInPrompt } from "@main/connectors/authPrompts";
import type { ConnectorAuthPromptIpcDeps } from "@main/types/connectors/authPromptIpc.types";

/**
 * A send decision identifies the pending draft. Message contents stay fixed in the waiting tool call. A confirmation answer is
 * checked against what the server asked before it is passed on, so the window cannot send the server anything else.
 */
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
      } else if (request.kind === "confirm") {
        const confirmation = deps.prompts.get(request.promptId)?.confirmation;
        if (!confirmation) return { ok: false, message: "This confirmation is no longer waiting for an answer." };
        const problem = confirmationResponseProblem(confirmation.request, request.response);
        if (problem) return { ok: false, message: problem };
        deps.prompts.settle(request.promptId, { kind: "confirmed", response: request.response });
      } else if (request.kind === "cancel") deps.prompts.settle(request.promptId, { kind: "cancelled" });
      else if (request.kind === "authorize") {
        const prompt = deps.prompts.get(request.promptId);
        if (prompt && isSignInPrompt(prompt)) await deps.connectors.signIn(prompt.connectorId);
      }
      return connectorAuthPromptGatewayReplySchema.parse({ ok: true, prompts: deps.prompts.pending() });
    } catch (error) {
      return { ok: false, message: error instanceof Error && error.message ? error.message : "The connector request could not be answered" };
    }
  });
  return () => { deps.ipc.removeHandler(connectorAuthPromptsChannel); };
}
