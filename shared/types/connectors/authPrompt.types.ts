import type { z } from "zod";
import type { connectorAuthPromptAnswerSchema, connectorAuthPromptSchema, connectorConfirmationSchema } from "@shared/connectors/authPrompt";

export type ConnectorAuthPrompt = z.infer<typeof connectorAuthPromptSchema>;
export type MailDraft = NonNullable<ConnectorAuthPrompt["mailDraft"]>;
export type ConnectorAuthPromptAnswer = z.infer<typeof connectorAuthPromptAnswerSchema>;
export type ConnectorConfirmation = z.infer<typeof connectorConfirmationSchema>;
export type ConnectorConfirmationRequest = ConnectorConfirmation["request"];
