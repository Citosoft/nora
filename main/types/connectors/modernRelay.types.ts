import type { ConnectorConfirmationOutcome } from "@main/types/connectors/authPrompt.types";
import type { GatewayRpcMessage, GatewayRpcReply } from "@main/types/connectors/gatewaySession.types";
import type { McpElicitationInput } from "@main/types/execution/mcpElicitation.types";
import type { McpTool } from "@shared/types/provider/mcp.types";

/** A runtime request the gateway can send in the per-request protocol, where servers ask for confirmation. */
export interface RelayableCall {
  message: GatewayRpcMessage & { id: string | number };
  /** The tool's schema as Nora last listed it, for the parameters the server asks to see mirrored into headers. */
  tool?: McpTool;
}

/** One HTTP request to the connector server, before Nora adds credentials. */
export interface ModernUpstreamRequest {
  headers: Record<string, string>;
  body: string;
}

export interface ModernRelayDeps {
  /** Sends with the connector's credentials; null when the connector needs a sign-in. */
  post(request: ModernUpstreamRequest, signal: AbortSignal): Promise<Response | null>;
  /** Asks the user in the waiting thread. */
  confirm(input: McpElicitationInput, signal: AbortSignal): Promise<ConnectorConfirmationOutcome>;
  connectorName: string;
}

/**
 * What the relay did with a call:
 * - `legacy`: the server does not take per-request calls (or not this one); forward the runtime's own request instead.
 * - `needs-auth`: nothing was sent because the connector needs a sign-in.
 * - `upstream`: an HTTP answer the gateway handles like any other upstream response (for example 401).
 * - `reply`: the JSON-RPC response to give the runtime, in the protocol version it speaks.
 */
export type ModernRelayOutcome =
  | { kind: "legacy"; remember: boolean }
  | { kind: "needs-auth" }
  | { kind: "upstream"; response: Response }
  | { kind: "reply"; body: GatewayRpcReply };
