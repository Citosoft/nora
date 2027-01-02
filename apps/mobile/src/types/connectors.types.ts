import type { ReactNode } from "react";
import type { ConnectorAuthPrompt } from "@shared/types/connectors/authPrompt.types";
import type { ConnectorSignInState, RemoteConnector, RemoteConnectorsRequest, RemoteConnectorsResponse } from "@shared/types/remote-access/connectors.types";
import type { CapabilityGate } from "@shared/types/remote-access/client/runtimeSession.types";
import type { RequestCardFold } from "./approval.types";
import type { IconName } from "./icon.types";

/** A computer's connectors and what they are asking, as an open chat follows them. */
export interface ConnectorsHandle {
  gate: CapabilityGate;
  /** Null until the computer has answered. */
  state: RemoteConnectorsResponse | null;
  /** Rejects with a message for the user. */
  send(request: RemoteConnectorsRequest): Promise<void>;
}

/** What to connect: a connector the computer already has, or a gallery service it may not have yet. */
export type ConnectorTarget = { kind: "connector"; connectorId: string } | { kind: "service"; galleryId: string };

export interface ConnectorConnection {
  connector: RemoteConnector | null;
  signIn: ConnectorSignInState | null;
}

export interface ConnectorPromptProps {
  prompt: ConnectorAuthPrompt;
  fold: RequestCardFold;
  position: string | null;
}

export interface PromptCardProps {
  icon: IconName;
  title: string;
  /** One quiet line under the title. */
  summary: string;
  accessibilityLabel: string;
  fold?: RequestCardFold | undefined;
  children: ReactNode;
}
