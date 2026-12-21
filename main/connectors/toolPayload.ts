import type { ConnectorToolCallResult } from "@main/types/connectors/connectors.types";

export function toolPayload(result: ConnectorToolCallResult): unknown {
  if (result.structuredContent) return result.structuredContent;
  for (const part of result.content) {
    if (part.type !== "text" || !part.text) continue;
    try { return JSON.parse(part.text) as unknown; } catch { continue; }
  }
  return undefined;
}
