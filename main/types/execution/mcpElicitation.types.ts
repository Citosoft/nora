import type { ApprovalRequest, QuestionRequest, RequestResponse, RuntimeRequest } from "@shared/types/conversation/contracts.types";

/** A single selectable enum option in an MCP elicitation schema (`oneOf` / `items.anyOf`). */
export interface McpElicitationEnumOption {
  const: string;
  title?: string;
}

/** Provider-agnostic JSON Schema property shape for MCP form elicitation fields. */
export interface McpElicitationPropertySchema {
  type?: string;
  title?: string;
  description?: string;
  default?: unknown;
  enum?: readonly unknown[];
  oneOf?: readonly unknown[];
  items?: unknown;
}

/** Provider-agnostic JSON Schema object for MCP form elicitation. */
export interface McpElicitationSchema {
  type?: string;
  title?: string;
  description?: string;
  properties?: Readonly<Record<string, unknown>>;
  required?: readonly string[];
}

/** Provider-agnostic MCP elicitation request (form or URL mode). */
export type McpElicitationInput =
  | {
      mode: "form";
      message?: string;
      title?: string;
      description?: string;
      requestedSchema: Readonly<Record<string, unknown>>;
    }
  | {
      mode: "url";
      message?: string;
      title?: string;
      description?: string;
      url: string;
      elicitationId?: string;
    };

/** Normalized MCP elicitation result compatible with both MCP SDK `ElicitResult` and ACP `CreateElicitationResponse`. */
export type McpElicitationResult =
  | { action: "accept"; content?: Record<string, string | number | boolean | string[]> }
  | { action: "decline" }
  | { action: "cancel" };

/** Runtime request details produced by mapping an MCP elicitation onto Nora's native request UI. */
export type McpElicitationRequestDetails = Pick<RuntimeRequest, "nativeId" | "title"> & (
  | Pick<ApprovalRequest, "kind" | "options" | "details">
  | Pick<QuestionRequest, "kind" | "questions">
);

export interface McpElicitationField {
  key: string;
  schema: McpElicitationPropertySchema;
  /** Maps displayed option label back to its schema const/enum value for single/multi-select enums. */
  labelToValue?: Map<string, string>;
}

export interface MappedMcpElicitation {
  details: McpElicitationRequestDetails;
  toResponse(response: RequestResponse): McpElicitationResult;
}
