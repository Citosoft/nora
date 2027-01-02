import type { ConnectorAuthPromptBroker } from "@main/types/connectors/authPrompt.types";
import type { ConnectorService } from "@main/types/connectors/connectors.types";
import type { ConnectorSignInState, RemoteConnectorsRequest, RemoteConnectorsResponse } from "@shared/types/remote-access/connectors.types";

/** Lets the account's other devices answer and sign in this computer's connectors. */
export interface RemoteConnectors {
  handle(request: RemoteConnectorsRequest): Promise<RemoteConnectorsResponse>;
  /** Abandons any sign-in still under way. */
  close(): void;
}
export interface RemoteConnectorsDeps {
  connectors: Pick<ConnectorService, "list" | "create" | "signIn" | "completeSignIn">;
  prompts: Pick<ConnectorAuthPromptBroker, "pending" | "get" | "settle">;
}
export interface RemoteConnectorSignIn {
  state: ConnectorSignInState;
  controller: AbortController;
}
