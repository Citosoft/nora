import type {
  MappedMcpElicitation,
  McpElicitationEnumOption,
  McpElicitationField,
  McpElicitationInput,
  McpElicitationPropertySchema,
  McpElicitationResult,
  McpElicitationSchema
} from "@main/types/execution/mcpElicitation.types";
import type { RequestQuestion } from "@shared/types/conversation/contracts.types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseSafeHttpUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function extractEnumOptions(entries: readonly unknown[]): McpElicitationEnumOption[] {
  const options: McpElicitationEnumOption[] = [];
  for (const entry of entries) {
    if (!isRecord(entry) || typeof entry.const !== "string") continue;
    options.push({ const: entry.const, ...(typeof entry.title === "string" ? { title: entry.title } : {}) });
  }
  return options;
}

function disambiguateOptions(options: readonly { value: string; label: string }[]): Map<string, string> {
  const labels = options.map(({ label }) => label);
  const unique = new Set(labels).size === labels.length;
  return new Map(options.map(({ value, label }, index) => [unique ? label : `${index + 1}. ${label}`, value]));
}

function fieldPrompt(key: string, schema: McpElicitationPropertySchema): string {
  const title = typeof schema.title === "string" && schema.title.trim() ? schema.title.trim() : key;
  const description = typeof schema.description === "string" && schema.description.trim() ? schema.description.trim() : null;
  return description && description !== title ? `${title} — ${description}` : title;
}

function asPropertySchema(value: unknown): McpElicitationPropertySchema {
  return isRecord(value) ? value as McpElicitationPropertySchema : {};
}

function mapProperty(key: string, rawSchema: unknown): { question: RequestQuestion; field: McpElicitationField } {
  const schema = asPropertySchema(rawSchema);
  const text = fieldPrompt(key, schema);

  if (schema.type === "boolean") {
    return {
      question: { id: key, text, options: ["Yes", "No"], multiple: false, allowOther: false },
      field: { key, schema }
    };
  }

  if (schema.type === "string") {
    const oneOf = Array.isArray(schema.oneOf) ? extractEnumOptions(schema.oneOf) : [];
    if (oneOf.length) {
      const labelToValue = disambiguateOptions(oneOf.map((option) => ({ value: option.const, label: option.title || option.const })));
      return {
        question: { id: key, text, options: [...labelToValue.keys()], multiple: false, allowOther: false },
        field: { key, schema, labelToValue }
      };
    }
    const enumValues = Array.isArray(schema.enum) ? schema.enum.filter((v): v is string => typeof v === "string") : [];
    if (enumValues.length) {
      const labelToValue = disambiguateOptions(enumValues.map((value) => ({ value, label: value })));
      return {
        question: { id: key, text, options: [...labelToValue.keys()], multiple: false, allowOther: false },
        field: { key, schema, labelToValue }
      };
    }
    const defaultValue = typeof schema.default === "string" && schema.default.trim() ? schema.default.trim() : null;
    return {
      question: { id: key, text, options: defaultValue ? [defaultValue] : [], multiple: false, allowOther: true },
      field: { key, schema }
    };
  }

  if (schema.type === "array" && isRecord(schema.items)) {
    const items = schema.items;
    const anyOf = Array.isArray(items.anyOf) ? extractEnumOptions(items.anyOf) : [];
    if (anyOf.length) {
      const labelToValue = disambiguateOptions(anyOf.map((option) => ({ value: option.const, label: option.title || option.const })));
      return {
        question: { id: key, text, options: [...labelToValue.keys()], multiple: true, allowOther: false },
        field: { key, schema, labelToValue }
      };
    }
    const itemEnum = Array.isArray(items.enum) ? items.enum.filter((v): v is string => typeof v === "string") : [];
    if (itemEnum.length) {
      const labelToValue = disambiguateOptions(itemEnum.map((value) => ({ value, label: value })));
      return {
        question: { id: key, text, options: [...labelToValue.keys()], multiple: true, allowOther: false },
        field: { key, schema, labelToValue }
      };
    }
  }

  if (schema.type === "number" || schema.type === "integer") {
    const defaultValue = typeof schema.default === "number" && Number.isFinite(schema.default) ? String(schema.default) : null;
    return {
      question: { id: key, text, options: defaultValue ? [defaultValue] : [], multiple: false, allowOther: true },
      field: { key, schema }
    };
  }

  return {
    question: { id: key, text, options: [], multiple: false, allowOther: true },
    field: { key, schema }
  };
}

function decodeFieldAnswer(field: McpElicitationField, values: readonly string[]): string | number | boolean | string[] {
  if (field.schema.type === "boolean") return values[0] === "Yes";
  if (field.schema.type === "array") {
    return values.map((value) => field.labelToValue?.get(value) ?? value);
  }
  const first = values[0] ?? "";
  if (field.labelToValue) {
    const mapped = field.labelToValue.get(first);
    if (mapped === undefined) throw new Error(`Unsupported elicitation choice for "${field.key}"`);
    return mapped;
  }
  if (field.schema.type === "number" || field.schema.type === "integer") {
    const parsed = Number(first);
    if (!Number.isFinite(parsed)) throw new Error(`Expected a numeric answer for "${field.key}"`);
    return field.schema.type === "integer" ? Math.trunc(parsed) : parsed;
  }
  return first;
}

/**
 * Maps a provider-agnostic MCP elicitation request (`form` or `url` mode) onto Nora's native approval or question UI.
 * - `url` mode becomes a browser sign-in approval with a validated http(s) URL and Continue / Decline / Cancel actions.
 * - Empty `form` schemas become one-click Confirm / Decline / Cancel approvals.
 * - `form` schemas with properties become structured questions.
 */
export function mapMcpElicitation(input: McpElicitationInput, nativeId: string, label: string): MappedMcpElicitation | null {
  if (input.mode === "url") {
    const safeUrl = parseSafeHttpUrl(input.url);
    if (!safeUrl) return null;
    const title = input.title?.trim() || input.message?.trim() || `${label} requires browser sign-in`;
    const reasonParts = [input.message?.trim(), input.description?.trim()]
      .filter((part): part is string => Boolean(part) && part !== title);
    const reason = reasonParts.length ? [...new Set(reasonParts)].join("\n\n") : undefined;
    return {
      details: {
        nativeId,
        kind: "approval",
        title,
        details: {
          kind: "network",
          ...(reason ? { reason } : {}),
          target: safeUrl,
          url: safeUrl
        },
        options: [
          { id: "accept", label: "Continue", intent: "allow", scope: "once", description: "Confirm after opening the link and finishing sign-in." },
          { id: "decline", label: "Decline", intent: "deny", scope: "once", description: "Decline this sign-in request." },
          { id: "cancel", label: "Cancel", intent: "cancel", scope: "once", description: "Cancel this request." }
        ]
      },
      toResponse: (response): McpElicitationResult => {
        if (response.kind !== "approval") throw new Error("Unsupported elicitation URL response");
        if (response.optionId === "accept") return { action: "accept" };
        if (response.optionId === "cancel") return { action: "cancel" };
        return { action: "decline" };
      }
    };
  }

  const schema = input.requestedSchema as McpElicitationSchema;
  const title = input.title?.trim() || input.message?.trim() || schema.title?.trim() || `${label} needs confirmation`;
  const rawProperties = isRecord(schema.properties) ? schema.properties : {};
  const properties = Object.entries(rawProperties);

  if (properties.length === 0) {
    const reason = input.description?.trim()
      || (input.title?.trim() && input.message?.trim() && input.message.trim() !== title ? input.message.trim() : undefined)
      || (typeof schema.description === "string" && schema.description.trim() ? schema.description.trim() : undefined);
    return {
      details: {
        nativeId,
        kind: "approval",
        title,
        ...(reason ? { details: { kind: "tool", reason } } : {}),
        options: [
          { id: "accept", label: "Confirm", intent: "allow", scope: "once" },
          { id: "decline", label: "Decline", intent: "deny", scope: "once", description: "Tell the server no." },
          { id: "cancel", label: "Cancel", intent: "cancel", scope: "once", description: "Dismiss without answering." }
        ]
      },
      toResponse: (response): McpElicitationResult => {
        if (response.kind !== "approval") throw new Error("Unsupported elicitation confirmation response");
        if (response.optionId === "accept") return { action: "accept", content: {} };
        if (response.optionId === "cancel") return { action: "cancel" };
        return { action: "decline" };
      }
    };
  }

  const requiredFields = new Set(
    Array.isArray(schema.required)
      ? schema.required.filter((entry): entry is string => typeof entry === "string")
      : []
  );
  const mapped = properties.map(([key, propSchema]) => {
    const entry = mapProperty(key, propSchema);
    return requiredFields.has(key)
      ? entry
      : { ...entry, question: { ...entry.question, required: false } };
  });
  const questions = mapped.map((entry) => entry.question);
  const fields = mapped.map((entry) => entry.field);

  return {
    details: {
      nativeId,
      kind: "question",
      title,
      questions
    },
    toResponse: (response): McpElicitationResult => {
      if (response.kind !== "question") throw new Error("Unsupported elicitation question response");
      const content: Record<string, string | number | boolean | string[]> = {};
      for (const field of fields) {
        const answer = response.answers[field.key];
        if (!answer?.length) continue;
        content[field.key] = decodeFieldAnswer(field, answer);
      }
      return { action: "accept", content };
    }
  };
}
