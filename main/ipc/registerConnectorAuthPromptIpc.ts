import {
  connectorAuthPromptGatewayReplySchema,
  connectorAuthPromptGatewayRequestSchema,
  connectorAuthPromptsChannel
} from "@shared/connectors/authPrompt";
import { isSignInPrompt } from "@main/connectors/authPrompts";
import { answerConnectorPrompt } from "@main/connectors/promptAnswers";
import type { ConnectorAuthPromptIpcDeps } from "@main/types/connectors/authPromptIpc.types";

/** The window lists and answers connector prompts here; only the user's Authorize starts a sign-in. */
export function registerConnectorAuthPromptIpc(deps: ConnectorAuthPromptIpcDeps): () => void {
  deps.ipc.handle(connectorAuthPromptsChannel, async (event, input) => {
    if (!deps.isAllowedSender(event)) return { ok: false, message: "This window cannot answer connector requests" };
    const parsed = connectorAuthPromptGatewayRequestSchema.safeParse(input);
    if (!parsed.success) return { ok: false, message: "This connector request is not valid" };
    try {
      const request = parsed.data;
      if (request.kind === "authorize") {
        const prompt = deps.prompts.get(request.promptId);
        if (prompt && isSignInPrompt(prompt)) await deps.connectors.signIn(prompt.connectorId);
      } else if (request.kind !== "pending") {
        const problem = answerConnectorPrompt(deps.prompts, request);
        if (problem) return { ok: false, message: problem };
      }
      return connectorAuthPromptGatewayReplySchema.parse({ ok: true, prompts: deps.prompts.pending() });
    } catch (error) {
      return { ok: false, message: error instanceof Error && error.message ? error.message : "The connector request could not be answered" };
    }
  });
  return () => { deps.ipc.removeHandler(connectorAuthPromptsChannel); };
}
