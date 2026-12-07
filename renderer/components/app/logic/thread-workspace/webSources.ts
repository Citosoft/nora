import type { TimelineItem, ToolActivity, ToolWebSource } from "@shared/types/conversation/contracts.types";
import { extractWebSourcesFromText, isWebSearchToolName, mergeWebSources, normalizeWebSourceUrl } from "@shared/conversations/webSources";
import type { ThreadWebSource } from "@/components/app/types/threadWebSources.types";

function formatSourceLocation(url: string): { host: string; displayUrl: string } {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./i, "");
    const path = `${parsed.pathname === "/" ? "" : parsed.pathname}${parsed.search}`;
    return { host, displayUrl: `${host}${path}` };
  } catch {
    return { host: url, displayUrl: url };
  }
}

function toolFallbackSources(tool: ToolActivity): ToolWebSource[] {
  if (tool.state === "failed" || tool.state === "declined") return [];
  const labelMatches = isWebSearchToolName(tool.label);
  const serverMatches = tool.details?.detail ? isWebSearchToolName(tool.details.detail) : false;
  if (!labelMatches && !serverMatches) return [];
  return mergeWebSources(
    extractWebSourcesFromText(tool.output),
    tool.details?.input ? extractWebSourcesFromText(tool.details.input) : []
  );
}

/**
 * Collects web sources surfaced by web search and fetch tools in this thread, newest first and deduplicated by URL.
 * Prefers structured provider sources (`details.webSources`) and falls back to links in web-search tool text so
 * earlier threads and MCP web search tools also populate the panel.
 */
export function collectThreadWebSources(items: readonly TimelineItem[]): ThreadWebSource[] {
  const byUrl = new Map<string, ThreadWebSource>();
  for (const item of items) {
    if (item.kind !== "tool") continue;
    const rawSources = mergeWebSources(item.details?.webSources, toolFallbackSources(item));
    for (const source of rawSources) {
      const url = normalizeWebSourceUrl(source.url);
      if (!url) continue;
      const existing = byUrl.get(url);
      const title = source.title ?? existing?.title ?? null;
      const { host, displayUrl } = existing ?? formatSourceLocation(url);
      byUrl.delete(url);
      byUrl.set(url, { url, title, host, displayUrl, itemId: item.id, createdAt: item.createdAt });
    }
  }
  return [...byUrl.values()].reverse();
}
