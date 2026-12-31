import { areQuestionAnswersComplete } from "@shared/conversations/questionAnswers";
import type { ConnectorConfirmationRequest } from "@shared/types/connectors/authPrompt.types";
import type { RequestResponse } from "@shared/types/conversation/contracts.types";

/** Why an answer cannot go to the server as it stands, or null when it fits the confirmation the server asked for. */
export function confirmationResponseProblem(request: ConnectorConfirmationRequest, response: RequestResponse): string | null {
  if (request.kind === "approval") {
    if (response.kind !== "approval" || !request.options.some((option) => option.id === response.optionId)) return "Choose one of the offered options.";
    return null;
  }
  if (response.kind !== "question") return "Answer the questions to continue.";
  const known = new Set(request.questions.map((question) => question.id));
  if (Object.keys(response.answers).some((id) => !known.has(id))) return "These answers do not match what the connector asked.";
  return areQuestionAnswersComplete(request.questions, response.answers) ? null : "Answer every required question to continue.";
}
