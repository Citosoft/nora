import { getJsonObject, getNumber, getString, type JsonObject, type JsonValue } from "@main/jsonValue";
import type { GatewayRpcReply, GatewayRpcRequest } from "@main/types/connectors/gatewaySession.types";
import type { ModernUpstreamRequest, RelayableCall } from "@main/types/connectors/modernRelay.types";
import type { McpElicitationInput, McpElicitationResult } from "@main/types/execution/mcpElicitation.types";
import type { McpTool } from "@shared/types/provider/mcp.types";

/** The first protocol version that carries its metadata on every request and asks for input through `input_required` results. */
export const MODERN_PROTOCOL_VERSION = "2026-07-28";
/** How Nora names itself to connector servers it calls on a runtime's behalf. */
export const GATEWAY_CLIENT_INFO = { name: "nora-gateway", version: "1.0.0" } as const;

const PROTOCOL_VERSION_META = "io.modelcontextprotocol/protocolVersion";
const CLIENT_INFO_META = "io.modelcontextprotocol/clientInfo";
const CLIENT_CAPABILITIES_META = "io.modelcontextprotocol/clientCapabilities";
/** Nora shows forms and opens links; it offers no sampling or roots, so servers never ask for those. */
const CLIENT_CAPABILITIES = { elicitation: { form: {}, url: {} } } as const;
/** The only requests a server may answer with `input_required`. */
const RELAYED_METHODS = new Set(["tools/call", "resources/read", "prompts/get"]);
/** Header mismatch, missing client capability and unsupported version: only per-request servers send these. */
export const MODERN_ERROR = { headerMismatch: -32020, missingCapability: -32021, unsupportedVersion: -32022 } as const;
const MODERN_ERROR_CODES = new Set<number>(Object.values(MODERN_ERROR));
const HEADER_TOKEN = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/;
const DATED_VERSION = /^\d{4}-\d{2}-\d{2}$/;

/** True for a handshake-era version (or none, which servers read as 2025-03-26). Unknown spellings count as neither era. */
const isLegacyVersion = (version: string | null | undefined): boolean => !version || (DATED_VERSION.test(version) && version < MODERN_PROTOCOL_VERSION);

/**
 * The call to send in the per-request protocol, when the runtime speaks a handshake-era version and sent a single request a server
 * may need confirmation for. A runtime that already speaks the per-request protocol handles confirmations itself and is left alone.
 */
export function relayableCall(rpc: GatewayRpcRequest, protocolHeader: string | undefined, tools: readonly McpTool[]): RelayableCall | null {
  const [message] = rpc.messages;
  if (rpc.batch || rpc.messages.length !== 1 || !message || message.id === undefined || !RELAYED_METHODS.has(message.method)) return null;
  const metaVersion = getString(getJsonObject(message.params?._meta)?.[PROTOCOL_VERSION_META]);
  if (!isLegacyVersion(protocolHeader) || metaVersion !== null) return null;
  const name = message.method === "tools/call" ? getString(message.params?.name) : null;
  const tool = name ? tools.find((entry) => entry.name === name) : undefined;
  return { message: { ...message, id: message.id }, ...(tool ? { tool } : {}) };
}

/** Header-safe ASCII as-is; anything else in the base64 sentinel form the transport defines. */
export function encodeHeaderValue(value: string): string {
  const plain = /^[\x21-\x7e](?:[\x20-\x7e\t]*[\x21-\x7e])?$/.test(value) && !(value.startsWith("=?base64?") && value.endsWith("?="));
  return plain ? value : `=?base64?${Buffer.from(value, "utf8").toString("base64")}?=`;
}

/** Mirrors arguments whose schema property names an `x-mcp-header`, following only `properties` chains as the transport requires. */
function addParamHeaders(schema: JsonValue | undefined, args: JsonValue | undefined, headers: Record<string, string>): void {
  const properties = getJsonObject(getJsonObject(schema)?.properties);
  if (!properties) return;
  const values = getJsonObject(args);
  for (const [key, property] of Object.entries(properties)) {
    const value = values?.[key];
    const name = getString(getJsonObject(property)?.["x-mcp-header"]);
    if (name && HEADER_TOKEN.test(name)) {
      if (typeof value === "string") headers[`mcp-param-${name.toLowerCase()}`] = encodeHeaderValue(value);
      else if (typeof value === "boolean" || (typeof value === "number" && Number.isSafeInteger(value))) headers[`mcp-param-${name.toLowerCase()}`] = String(value);
    }
    addParamHeaders(property, value, headers);
  }
}

/** Builds one attempt of the call: the runtime's params plus Nora's metadata, and on a retry the user's answers and the server's state. */
export function modernRequest(call: RelayableCall, attempt: { id: string | number; inputResponses?: JsonObject; requestState?: string }): ModernUpstreamRequest {
  const params = call.message.params ?? {};
  const rest = Object.fromEntries(Object.entries(params).filter(([key]) => key !== "inputResponses" && key !== "requestState"));
  const meta = getJsonObject(params._meta) ?? {};
  const body = {
    jsonrpc: "2.0", id: attempt.id, method: call.message.method,
    params: {
      ...rest,
      _meta: { ...meta, [PROTOCOL_VERSION_META]: MODERN_PROTOCOL_VERSION, [CLIENT_INFO_META]: GATEWAY_CLIENT_INFO, [CLIENT_CAPABILITIES_META]: CLIENT_CAPABILITIES },
      ...(attempt.inputResponses ? { inputResponses: attempt.inputResponses } : {}),
      ...(attempt.requestState !== undefined ? { requestState: attempt.requestState } : {})
    }
  };
  const headers: Record<string, string> = {
    "content-type": "application/json",
    accept: "application/json, text/event-stream",
    "mcp-protocol-version": MODERN_PROTOCOL_VERSION,
    "mcp-method": call.message.method
  };
  const name = getString(params.name) ?? getString(params.uri);
  if (name !== null) headers["mcp-name"] = encodeHeaderValue(name);
  if (call.tool) addParamHeaders(call.tool.inputSchema, params.arguments, headers);
  return { headers, body: JSON.stringify(body) };
}

function parseJson(text: string): JsonObject | null {
  try { return getJsonObject(JSON.parse(text)); } catch { return null; }
}

/** Every JSON-RPC message in a server-sent event stream; comment and keep-alive lines are ignored. */
function eventMessages(text: string): JsonObject[] {
  return text.split(/\r?\n\r?\n/).flatMap((event) => {
    const data = event.split(/\r?\n/).filter((line) => line.startsWith("data:")).map((line) => line.slice(5).replace(/^ /, "")).join("\n");
    const message = data ? parseJson(data) : null;
    return message ? [message] : [];
  });
}

/** The server's response to request `id`, whether sent as JSON or at the end of an event stream; progress notifications are dropped. */
export async function readReply(response: Response, id: string | number): Promise<JsonObject | null> {
  const text = await response.text();
  const messages = (response.headers.get("content-type") ?? "").includes("text/event-stream") ? eventMessages(text) : [parseJson(text)].filter((m): m is JsonObject => m !== null);
  const answers = messages.filter((message) => "result" in message || "error" in message);
  return answers.find((message) => message.id === id) ?? answers.find((message) => message.id === undefined || message.id === null) ?? null;
}

export const errorCode = (reply: JsonObject | null): number | null => getNumber(getJsonObject(reply?.error)?.code);

/** A per-request server says so through its error codes; any other refusal of the first attempt comes from a handshake-era server. */
export const isModernError = (reply: JsonObject | null): boolean => MODERN_ERROR_CODES.has(errorCode(reply) ?? 0);

/** The final result as a handshake-era runtime expects it: without the per-request result type. */
export function legacyReply(id: string | number, result: JsonObject): GatewayRpcReply {
  const legacy: JsonObject = {};
  for (const [key, value] of Object.entries(result)) if (key !== "resultType") legacy[key] = value;
  return { jsonrpc: "2.0", id, result: legacy };
}

export function errorReply(id: string | number, reply: JsonObject): GatewayRpcReply {
  const error = getJsonObject(reply.error);
  return { jsonrpc: "2.0", id, error: { code: getNumber(error?.code) ?? -32603, message: getString(error?.message) ?? "The connector could not complete this request." } };
}

/** A failure Nora explains itself: a tool result the model reads, or an error for resources and prompts. */
export function failureReply(call: RelayableCall, text: string): GatewayRpcReply {
  return call.message.method === "tools/call"
    ? { jsonrpc: "2.0", id: call.message.id, result: { content: [{ type: "text", text }], isError: true } }
    : { jsonrpc: "2.0", id: call.message.id, error: { code: -32603, message: text } };
}

/** Reads an `elicitation/create` input request; null when it is neither a form nor an http(s) link. */
export function elicitationInput(params: JsonObject | null): McpElicitationInput | null {
  if (!params) return null;
  const message = getString(params.message);
  const text = message ? { message } : {};
  const url = getString(params.url);
  const mode = getString(params.mode) ?? (url ? "url" : "form");
  if (mode === "url") return url ? { mode: "url", url, ...text } : null;
  if (mode !== "form") return null;
  return { mode: "form", requestedSchema: getJsonObject(params.requestedSchema) ?? { type: "object", properties: {} }, ...text };
}

/** The user's answer as JSON for `inputResponses`. */
export function elicitResultJson(result: McpElicitationResult): JsonObject {
  return result.action === "accept" && result.content ? { action: "accept", content: result.content } : { action: result.action };
}
