import type { ConnectorAuthPrompt, ConnectorAuthPromptAnswer, ConnectorConfirmation, MailDraft } from "@shared/types/connectors/authPrompt.types";
import type { McpServerLogo } from "@shared/types/provider/mcp.types";

export type AnswerConnectorAuthPrompt = (answer: ConnectorAuthPromptAnswer) => Promise<void>;

export interface ConnectorAuthPromptsState {
  prompts: readonly ConnectorAuthPrompt[];
  answer: AnswerConnectorAuthPrompt;
}

export interface ConnectorAuthAnswerState {
  sending: ConnectorAuthPromptAnswer["kind"] | null;
  error: string | null;
  send(answer: ConnectorAuthPromptAnswer): Promise<boolean>;
}

export interface ConnectorAuthPromptStackProps {
  conversationId: string;
}

export interface MailDraftCardProps {
  promptId: string;
  draft: MailDraft;
  onAnswer: AnswerConnectorAuthPrompt;
}

export interface ConnectorAuthCardProps {
  prompt: ConnectorAuthPrompt;
  logo?: McpServerLogo;
  onAnswer: AnswerConnectorAuthPrompt;
}

export interface ConnectorConfirmationCardProps {
  prompt: ConnectorAuthPrompt;
  confirmation: ConnectorConfirmation;
  logo?: McpServerLogo;
  onAnswer: AnswerConnectorAuthPrompt;
}
