import type { JsonObject } from "@main/jsonValue";
import type { StoredConnector } from "@main/types/connectors/connectors.types";

/** One JSON-RPC request or notification a runtime sent through the gateway; notifications have no `id`. */
export interface GatewayRpcMessage {
  method: string;
  id?: string | number;
  params?: JsonObject;
}
/** A runtime's POST body, keeping whether it arrived as a batch so a local answer has the same shape. */
export interface GatewayRpcRequest { batch: boolean; messages: GatewayRpcMessage[]; }

export type GatewayRpcReply = { jsonrpc: "2.0"; id: string | number } & ({ result: JsonObject } | { error: { code: number; message: string } });
/** An answer the gateway gives itself instead of forwarding upstream. */
export interface GatewayLocalReply { status: number; body?: GatewayRpcReply | GatewayRpcReply[]; }

/** Upstream MCP sessions Nora opens for runtimes that finished their handshake while the connector was signed out. */
export interface GatewaySessionBridge {
  /** The session header to add for `key`, opening an upstream session on first use; empty for servers without sessions. */
  headersFor(key: string, connector: StoredConnector, auth: Record<string, string>, protocolVersion: string, signal: AbortSignal): Promise<Record<string, string>>;
  forget(key: string): void;
  clear(): void;
}

/** One request the gateway sends to the connector server; credentials are added at send time and never come from the runtime. */
export interface GatewayUpstreamCall {
  method: string;
  headers: Record<string, string>;
  body?: Buffer | string;
  /** Set for a runtime that finished its handshake while signed out: the gateway adds the upstream session it opened for it. */
  bridge?: { key: string; protocolVersion: string };
}

/** What the gateway gives a runtime for a call: the server's own HTTP answer, a JSON-RPC reply Nora composed, or nothing until sign-in. */
export type GatewayDelivery =
  | { kind: "upstream"; response: Response }
  | { kind: "reply"; body: GatewayRpcReply }
  | { kind: "needs-auth" };
