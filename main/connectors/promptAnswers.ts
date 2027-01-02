import { confirmationResponseProblem } from "@shared/connectors/confirmationResponse";
import type { ConnectorAnswer } from "@shared/types/remote-access/connectors.types";
import type { ConnectorAuthPromptBroker } from "@main/types/connectors/authPrompt.types";

/**
 * Passes the user's answer to the waiting tool call, or says why it cannot be. A send decision identifies the pending draft, whose
 * contents stay fixed in the call, and a confirmation is checked against what the server asked, so no device can send anything else.
 */
export function answerConnectorPrompt(prompts: Pick<ConnectorAuthPromptBroker, "get" | "settle">, answer: ConnectorAnswer): string | null {
  const prompt = prompts.get(answer.promptId);
  switch (answer.kind) {
    case "decline": prompts.settle(answer.promptId, { kind: "declined" }); return null;
    case "cancel": prompts.settle(answer.promptId, { kind: "cancelled" }); return null;
    case "send-email":
      if (!prompt?.mailDraft) return "This email draft is no longer waiting for approval.";
      prompts.settle(answer.promptId, { kind: "send-email" });
      return null;
    case "confirm": {
      if (!prompt?.confirmation) return "This confirmation is no longer waiting for an answer.";
      const problem = confirmationResponseProblem(prompt.confirmation.request, answer.response);
      if (!problem) prompts.settle(answer.promptId, { kind: "confirmed", response: answer.response });
      return problem;
    }
  }
}
