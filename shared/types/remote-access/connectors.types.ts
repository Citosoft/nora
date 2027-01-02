import type { z } from "zod";
import type { connectorAnswerSchema, connectorSignInStateSchema, remoteConnectorSchema, remoteConnectorsRequestSchema, remoteConnectorsResponseSchema } from "@shared/remote-access/connectors";

export type ConnectorAnswer = z.infer<typeof connectorAnswerSchema>;
export type RemoteConnector = z.infer<typeof remoteConnectorSchema>;
export type ConnectorSignInState = z.infer<typeof connectorSignInStateSchema>;
export type RemoteConnectorsRequest = z.infer<typeof remoteConnectorsRequestSchema>;
export type RemoteConnectorsResponse = z.infer<typeof remoteConnectorsResponseSchema>;
