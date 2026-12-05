import { z } from "zod";
import type {
  JsonSchemaObject,
  StructuredOutputFailureMetadata,
  TextGenerationResult,
  TextGenerationUsage
} from "@main/types/ai/textGeneration.types";
import type { AiGenerationSource } from "@shared/appTypes";

/** Raised when a model returned a response that failed JSON extraction or Zod validation, preserving source usage metadata. */
export class StructuredOutputError extends Error {
  readonly provider: AiGenerationSource;
  readonly model: string | null;
  readonly usage: TextGenerationUsage | null;

  constructor(message: string, metadata: StructuredOutputFailureMetadata, options?: ErrorOptions) {
    super(message, options);
    this.name = "StructuredOutputError";
    this.provider = metadata.provider;
    this.model = metadata.model;
    this.usage = metadata.usage;
  }
}

/** Converts a Zod schema into a strict object-rooted JSON Schema compatible with Claude Agent SDK and Codex `--output-schema`. */
export function toStructuredOutputJsonSchema(schema: z.ZodType): JsonSchemaObject {
  const raw = z.toJSONSchema(schema, { io: "input", unrepresentable: "any" });
  if (!isSchemaRecord(raw)) {
    throw new Error("Structured output schema must convert to a JSON Schema object.");
  }
  const normalized = normalizeSchemaNode(raw);
  if (normalized.type !== "object") {
    throw new Error("Structured output schema must have an object root.");
  }
  return normalized;
}

/** Extracts and parses the first JSON object from model text, tolerating surrounding prose or markdown fences. */
export function extractJsonObject(text: string): unknown {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) {
    throw new Error("The model response had no JSON object.");
  }
  return JSON.parse(text.slice(start, end + 1)) as unknown;
}

/** Validates native `structuredOutput` when present, otherwise extracts and validates JSON from `text`. */
export function parseStructuredOutput<T>(
  result: Pick<TextGenerationResult, "text" | "structuredOutput">,
  schema: z.ZodType<T>
): T {
  const candidate = result.structuredOutput !== undefined ? result.structuredOutput : extractJsonObject(result.text);
  const parsed = schema.safeParse(candidate);
  if (!parsed.success) {
    const summary = parsed.error.issues.map((issue) => `${issue.path.join(".") || "root"}: ${issue.message}`).join("; ");
    throw new Error(`Structured output failed validation: ${summary || "invalid shape"}`);
  }
  return parsed.data;
}

/** Extracts a JSON object from raw model text and validates it against `schema`. */
export function parseStructuredText<T>(text: string, schema: z.ZodType<T>): T {
  return parseStructuredOutput({ text }, schema);
}

function isSchemaRecord(value: unknown): value is JsonSchemaObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function allowsNull(schema: JsonSchemaObject): boolean {
  if (schema.type === "null") return true;
  if (Array.isArray(schema.type) && schema.type.includes("null")) return true;
  if (Array.isArray(schema.anyOf) && schema.anyOf.some((entry) => isSchemaRecord(entry) && allowsNull(entry))) return true;
  return false;
}

function normalizeSchemaRecordMap(map: JsonSchemaObject): JsonSchemaObject {
  const result: JsonSchemaObject = {};
  for (const [key, value] of Object.entries(map)) {
    result[key] = isSchemaRecord(value) ? normalizeSchemaNode(value) : value;
  }
  return result;
}

function normalizeSchemaNode(node: JsonSchemaObject): JsonSchemaObject {
  const normalized: JsonSchemaObject = {};
  for (const [key, value] of Object.entries(node)) {
    if (key === "$schema") continue;
    if (key === "oneOf" && Array.isArray(value) && node.anyOf === undefined) {
      normalized.anyOf = value.map((entry) => (isSchemaRecord(entry) ? normalizeSchemaNode(entry) : entry));
      continue;
    }
    if ((key === "anyOf" || key === "allOf" || key === "prefixItems") && Array.isArray(value)) {
      normalized[key] = value.map((entry) => (isSchemaRecord(entry) ? normalizeSchemaNode(entry) : entry));
      continue;
    }
    if ((key === "items" || key === "not" || key === "additionalProperties") && isSchemaRecord(value)) {
      normalized[key] = normalizeSchemaNode(value);
      continue;
    }
    if ((key === "properties" || key === "$defs" || key === "definitions") && isSchemaRecord(value)) {
      normalized[key] = normalizeSchemaRecordMap(value);
      continue;
    }
    normalized[key] = value;
  }

  if (normalized.type === "object" && isSchemaRecord(normalized.properties)) {
    if (normalized.additionalProperties === undefined) {
      normalized.additionalProperties = false;
    }
    const existingRequired = new Set(
      Array.isArray(normalized.required) ? normalized.required.filter((entry): entry is string => typeof entry === "string") : []
    );
    const properties: JsonSchemaObject = {};
    for (const [propKey, propValue] of Object.entries(normalized.properties)) {
      if (!existingRequired.has(propKey) && isSchemaRecord(propValue) && !allowsNull(propValue)) {
        properties[propKey] = { anyOf: [propValue, { type: "null" }] };
      } else {
        properties[propKey] = propValue;
      }
    }
    normalized.properties = properties;
    normalized.required = Object.keys(properties);
  }

  return normalized;
}
