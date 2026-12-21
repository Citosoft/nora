import { createHash } from "node:crypto";
import { compileSelect, toolResultInput } from "@main/apps/selectRows";
import type { JsonValue } from "@main/jsonValue";
import type { ConnectorSubject } from "@shared/types/connectors/connectors.types";
import type { ConnectorCaller, ConnectorToolAccess, ConnectorToolCallResult } from "@main/types/connectors/connectors.types";
import type { ConnectorPollResult, ConnectorPollSpec, PollState } from "@main/types/scheduling/poll.types";

const MAX_SEEN_ITEMS = 500;
const MAX_REPORTED_ITEMS = 12;
const MAX_PAYLOAD_CHARS = 8_000;

function toolErrorText(result: ConnectorToolCallResult): string {
  const text = result.content
    .flatMap((part) => (part.type === "text" && part.text ? [part.text] : []))
    .join("\n")
    .trim();
  return text.slice(0, 400) || "The connector tool returned an error.";
}

function stableHash(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(value) ?? "").digest("hex").slice(0, 16);
}

function itemKey(item: unknown, idField?: string): string {
  if (item && typeof item === "object" && !Array.isArray(item)) {
    const record = item as Record<string, unknown>;
    const candidates = [idField, "id", "url", "key", "sha", "slug"].filter((k): k is string => !!k);
    for (const key of candidates) {
      const value = record[key];
      if (typeof value === "string" && value.trim()) return value.trim().slice(0, 256);
      if (typeof value === "number" && Number.isFinite(value)) return String(value);
    }
  }
  return stableHash(item);
}

function formatChangedItems(trigger: ConnectorPollSpec, items: readonly unknown[]): string {
  const shown = items.slice(0, MAX_REPORTED_ITEMS);
  const serialized = JSON.stringify(shown, null, 2);
  const clipped = serialized.length > MAX_PAYLOAD_CHARS
    ? `${serialized.slice(0, MAX_PAYLOAD_CHARS)}\n…(truncated)`
    : serialized;
  const more = items.length > shown.length ? ` (showing first ${shown.length} of ${items.length})` : "";
  return `Triggered by connector poll (${trigger.tool}) — ${items.length} new or updated ${items.length === 1 ? "item" : "items"}${more}:\n\n\`\`\`json\n${clipped}\n\`\`\``;
}

/**
 * Calls a connector MCP tool directly (zero LLM usage), optionally projects items via JSONata,
 * and diffs against previously seen fingerprints so the bot only wakes when new/changed items appear.
 */
export async function pollConnectorTrigger(input: {
  trigger: ConnectorPollSpec;
  connectors: ConnectorToolAccess;
  /** Whose connector access applies, and what is polling (for policy and usage attribution). */
  subject: ConnectorSubject;
  caller: ConnectorCaller;
  previous: PollState | null;
  manual: boolean;
  nowIso: string;
}): Promise<ConnectorPollResult> {
  const result = await input.connectors.call(
    input.trigger.connectorId,
    input.trigger.tool,
    input.trigger.args as Record<string, JsonValue>,
    { subject: input.subject, caller: input.caller }
  );
  if (result.isError) throw new Error(toolErrorText(result));
  const raw = toolResultInput(result);
  const selected = input.trigger.select?.trim()
    ? await compileSelect(input.trigger.select.trim()).evaluate(raw)
    : raw;
  const rows = selected === null || selected === undefined ? [] : Array.isArray(selected) ? selected : [selected];

  const prevSeen = input.previous?.seen ?? {};
  const nextSeen: Record<string, string> = {};
  const changed: JsonValue[] = [];

  for (const row of rows.slice(0, MAX_SEEN_ITEMS)) {
    const key = itemKey(row, input.trigger.idField);
    const fingerprint = stableHash(row);
    nextSeen[key] = fingerprint;
    if (prevSeen[key] !== fingerprint) {
      changed.push(row);
    }
  }
  // Keep previous keys up to cap so momentarily paginated items don't re-trigger immediately.
  for (const [key, value] of Object.entries(prevSeen)) {
    if (Object.keys(nextSeen).length >= MAX_SEEN_ITEMS) break;
    if (!(key in nextSeen)) nextSeen[key] = value;
  }

  const nextState: PollState = { seen: nextSeen, lastPolledAt: input.nowIso };

  // First scheduled poll establishes a baseline so turning on a monitor doesn't flood the bot with historical items.
  if (!input.previous && !input.manual) {
    return { kind: "baseline", nextState, itemCount: rows.length };
  }
  if (!changed.length) {
    if (input.manual && rows.length) {
      return {
        kind: "changed",
        nextState,
        count: rows.length, items: rows.slice(0, MAX_REPORTED_ITEMS),
        summary: `Manual poll of ${input.trigger.tool} (${rows.length} current ${rows.length === 1 ? "item" : "items"})`,
        context: formatChangedItems(input.trigger, rows)
      };
    }
    return { kind: "unchanged", nextState };
  }
  return {
    kind: "changed",
    nextState,
    count: changed.length, items: changed.slice(0, MAX_REPORTED_ITEMS),
    summary: `${changed.length} new/changed ${changed.length === 1 ? "item" : "items"} from ${input.trigger.tool}`,
    context: formatChangedItems(input.trigger, changed)
  };
}
