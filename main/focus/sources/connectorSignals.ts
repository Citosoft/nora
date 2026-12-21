import { createHash } from "node:crypto";
import { externalUrlSchema } from "@shared/focus/home";
import type { Connector } from "@shared/types/connectors/connectors.types";
import type { ExternalSignalKind } from "@shared/types/focus/home.types";
import type { ExternalCandidate, FocusWorkspace } from "@main/types/focus/home.types";
import type { ConnectorSignalsDeps } from "@main/types/focus/sources.types";

type ConnectorTool = Connector["tools"][number];

interface SignalProbe {
  category: ExternalSignalKind;
  tool: string;
  args: Record<string, never>;
}

const MAX_ITEMS_PER_CONNECTOR = 4;

function requiredArgs(tool: ConnectorTool): string[] {
  const schema = tool.inputSchema;
  if (!schema || typeof schema !== "object") return [];
  const required = (schema as Record<string, unknown>).required;
  return Array.isArray(required) ? required.filter((entry): entry is string => typeof entry === "string") : [];
}

function isReadOnlyName(name: string): boolean {
  return /^(list|get|search|fetch|find|read)[_-]/i.test(name)
    && !/(send|create|delete|remove|update|post|reply|comment|edit|write|mark|archive|close|deploy|trigger)/i.test(name);
}

function matchSignalProbe(connector: Connector): SignalProbe | null {
  const label = `${connector.name} ${connector.serverName} ${connector.url}`.toLowerCase();
  const candidates = connector.tools.filter((tool) => isReadOnlyName(tool.name) && requiredArgs(tool).length === 0);
  if (!candidates.length) return null;

  const findTool = (pattern: RegExp) => candidates.find((tool) => pattern.test(tool.name));

  if (/(slack|teams|discord)/.test(label)) {
    const tool = findTool(/mention|unread|inbox|message/i);
    if (tool) return { category: "chat", tool: tool.name, args: {} };
  }
  if (/(linear|jira)/.test(label)) {
    const tool = findTool(/my[_-]?issues|assigned|list[_-]?issues|issues/i);
    if (tool) return { category: "issue", tool: tool.name, args: {} };
  }
  if (/(sentry|vercel)/.test(label)) {
    const tool = findTool(/deployment|error|issue|alert/i);
    if (tool) return { category: "deploy", tool: tool.name, args: {} };
  }
  return null;
}

function extractRows(payload: unknown): Record<string, unknown>[] {
  if (Array.isArray(payload)) return payload.filter((row): row is Record<string, unknown> => Boolean(row && typeof row === "object"));
  if (!payload || typeof payload !== "object") return [];
  const obj = payload as Record<string, unknown>;
  for (const key of ["items", "issues", "deployments", "messages", "results", "nodes", "data"]) {
    if (Array.isArray(obj[key])) return extractRows(obj[key]);
  }
  return [];
}

function readString(row: Record<string, unknown>, keys: readonly string[]): string {
  for (const key of keys) {
    const value = row[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}

function safeUrl(value: string): string | null {
  if (!value) return null;
  const parsed = externalUrlSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export async function collectConnectorSignals(
  workspaces: readonly FocusWorkspace[],
  deps: ConnectorSignalsDeps
): Promise<ExternalCandidate[]> {
  const seen = new Set<string>();
  const probes: Array<{ connector: Connector; probe: SignalProbe; workspaceId: string }> = [];

  for (const workspace of workspaces) {
    const subject = { workspaceId: workspace.id, botId: null };
    for (const connector of deps.connectors.available(subject)) {
      if (!connector.enabled || connector.status !== "connected" || seen.has(connector.id)) continue;
      const probe = matchSignalProbe(connector);
      if (!probe) continue;
      seen.add(connector.id);
      probes.push({ connector, probe, workspaceId: workspace.id });
    }
  }

  const results = await Promise.allSettled(probes.map(async ({ connector, probe, workspaceId }): Promise<ExternalCandidate[]> => {
    const response = await deps.connectors.call(
      connector.id,
      probe.tool,
      probe.args,
      { subject: { workspaceId, botId: null }, caller: { kind: "home-triage" } }
    );
    if (response.isError) return [];
    let payload: unknown = response.structuredContent;
    if (!payload) {
      const text = response.content.find((entry) => entry.type === "text" && typeof entry.text === "string")?.text;
      if (text) {
        try { payload = JSON.parse(text); } catch { payload = null; }
      }
    }
    const rows = extractRows(payload).slice(0, MAX_ITEMS_PER_CONNECTOR);
    const out: ExternalCandidate[] = [];
    for (const row of rows) {
      const title = readString(row, ["title", "name", "subject", "summary", "text", "message"]);
      if (!title) continue;
      const detail = readString(row, ["description", "body", "snippet", "status", "state", "stateName", "text", "culprit"]) || title;
      const at = readString(row, ["updatedAt", "updated_at", "createdAt", "created_at", "lastSeen", "ts", "timestamp"]);
      const url = safeUrl(readString(row, ["url", "webUrl", "html_url", "permalink", "link"]));
      const itemId = readString(row, ["id", "identifier", "key", "uid"]) || title;
      const key = createHash("sha256").update(`connector:${connector.id}:${itemId}:${at}`).digest("hex");
      out.push({
        key,
        external: {
          category: probe.category,
          title: title.slice(0, 180),
          source: connector.name.slice(0, 120),
          detail: detail.slice(0, 600),
          at: at.slice(0, 50),
          url
        }
      });
    }
    return out;
  }));

  return results.flatMap((result) => result.status === "fulfilled" ? result.value : []);
}
