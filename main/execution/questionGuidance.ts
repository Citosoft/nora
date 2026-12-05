import { isAcpProviderKind } from "@shared/providers/providerKinds";
import { TOOL_OUTPUT_GUIDANCE } from "./tool-output/guidance";
import type { QuestionTool } from "@main/types/execution/questionGuidance.types";

function interactiveQuestionGuidance(tool: QuestionTool): string {
  if (tool === "acp-elicitation") {
    return "Nora displays interactive question widgets from ACP form elicitation and structured question tools. When the user asks for question mode, choice mode, or selectable options, use your interactive question or elicitation tool rather than writing a question and choices as plain text. Use it for clarification questions with predefined choices. Wait for the user's selection before continuing. Never claim to have used question mode unless you called the tool.";
  }
  return `Nora displays interactive question widgets from the ${tool} tool. When the user asks for question mode, choice mode, or selectable options, use ${tool} rather than writing a question and choices as plain text. Use this tool for clarification questions with predefined choices. Wait for the user's selection before continuing. Never claim to have used question mode unless you called the tool.`;
}

/** Stable runtime guidance for bounded reads and typed interactive questions. */
export function questionGuidance(tool: QuestionTool, roleGuidance?: string): string {
  return [roleGuidance, TOOL_OUTPUT_GUIDANCE, interactiveQuestionGuidance(tool)].filter(Boolean).join("\n\n");
}

/** The question tool each runtime exposes, which decides how it wraps a thread's guidance; null for runtimes that add none. */
export function questionToolOf(providerKind: string): QuestionTool | null {
  if (providerKind === "claude") return "AskUserQuestion";
  if (providerKind === "codex") return "request_user_input";
  if (isAcpProviderKind(providerKind)) return "acp-elicitation";
  return null;
}
