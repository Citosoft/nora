import type { ConnectorAuthPrompt, ConnectorConfirmationRequest } from "@shared/types/connectors/authPrompt.types";
import type { RequestResponse } from "@shared/types/conversation/contracts.types";
import type { McpServerLogo } from "@shared/types/provider/mcp.types";
import type { McpElicitationResult } from "@main/types/execution/mcpElicitation.types";

export type ConnectorAuthPromptOutcome =
  | { kind: "signed-in" }
  | { kind: "send-email" }
  | { kind: "confirmed"; response: RequestResponse }
  | { kind: "declined" }
  | { kind: "cancelled" }
  | { kind: "unanswered" };

/**
 * How a server's confirmation ended. `unanswered` means it lapsed or the runtime gave up; `unavailable` means no thread could
 * show it (for example a connector probe), so nothing was asked.
 */
export type ConnectorConfirmationOutcome =
  | { kind: "answered"; result: McpElicitationResult }
  | { kind: "unanswered" }
  | { kind: "unavailable" };

export interface ConnectorAuthPromptDraft {
  conversationIds: readonly string[];
  connectorId: string;
  connectorName: string;
  serverName: string;
  logo?: McpServerLogo;
  message?: string;
  mailDraft?: ConnectorAuthPrompt["mailDraft"];
  /** A server's confirmation; the broker adds when it lapses. */
  confirmation?: ConnectorConfirmationRequest;
}

export interface ConnectorAuthPromptBrokerOptions {
  nextId(): string;
  now(): string;
  timeoutMs: number;
  onChanged(prompts: readonly ConnectorAuthPrompt[]): void;
}

export interface ConnectorAuthPromptBroker {
  ask(draft: ConnectorAuthPromptDraft, signal: AbortSignal): Promise<ConnectorAuthPromptOutcome>;
  pending(): readonly ConnectorAuthPrompt[];
  get(id: string): ConnectorAuthPrompt | undefined;
  /** Settles every open OAuth sign-in prompt for this connector as signed-in (e.g. after OAuth finishes). */
  signedIn(connectorId: string): void;
  settle(id: string, outcome: ConnectorAuthPromptOutcome): void;
}
