import type { ToolWebSource } from "@shared/types/conversation/contracts.types";

const MAX_WEB_SOURCES = 100;
const MAX_URL_LENGTH = 4_096;
const MAX_TITLE_LENGTH = 512;
const MAX_JSON_DEPTH = 8;
const MAX_JSON_NODES = 2_000;

const URL_KEYS = ["url", "uri", "href", "link"] as const;
const TITLE_KEYS = ["title", "name"] as const;
const MARKDOWN_LINK_RE = /(!?)\[([^\]\n]{1,512})\]\((https?:\/\/[^\s<>()]+(?:\([^\s<>()]*\)[^\s<>()]*)*)\)/gi;
const BARE_URL_RE = /\bhttps?:\/\/[^\s<>"'`]+/gi;

function stripTrailingPunctuation(raw: string): string {
  let value = raw.trim();
  while (value.length > 0) {
    const last = value[value.length - 1];
    if (last === "." || last === "," || last === ";" || last === ":" || last === "!" || last === "?" || last === "]" || last === "}" || last === ">") {
      value = value.slice(0, -1);
      continue;
    }
    if (last === ")") {
      const opens = (value.match(/\(/g) ?? []).length;
      const closes = (value.match(/\)/g) ?? []).length;
      if (closes > opens) {
        value = value.slice(0, -1);
        continue;
      }
    }
    break;
  }
  return value;
}

/** Validates and normalizes an http(s) URL; returns null for non-web schemes or malformed URLs. */
export function normalizeWebSourceUrl(raw: string): string | null {
  const cleaned = stripTrailingPunctuation(raw);
  if (!cleaned || cleaned.length > MAX_URL_LENGTH) return null;
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    if (!parsed.hostname) return null;
    const normalized = parsed.toString();
    return normalized.length <= MAX_URL_LENGTH ? normalized : null;
  } catch {
    return null;
  }
}

function normalizeTitle(raw: string | undefined, url: string): string | undefined {
  if (!raw) return undefined;
  const cleaned = raw.replace(/\s+/g, " ").trim().slice(0, MAX_TITLE_LENGTH);
  if (!cleaned || cleaned === url) return undefined;
  return cleaned;
}

/** Deduplicates web sources by normalized URL, upgrading untitled entries when a title is available. */
export function mergeWebSources(...lists: readonly (readonly ToolWebSource[] | undefined)[]): ToolWebSource[] {
  const byUrl = new Map<string, ToolWebSource>();
  for (const list of lists) {
    if (!list) continue;
    for (const entry of list) {
      const url = normalizeWebSourceUrl(entry.url);
      if (!url) continue;
      const title = normalizeTitle(entry.title, url);
      const existing = byUrl.get(url);
      if (existing) {
        if (!existing.title && title) byUrl.set(url, { url, title });
      } else if (byUrl.size < MAX_WEB_SOURCES) {
        byUrl.set(url, title ? { url, title } : { url });
      }
    }
  }
  return [...byUrl.values()];
}

/** Extracts markdown links and bare http(s) URLs from tool text output. */
export function extractWebSourcesFromText(text: string): ToolWebSource[] {
  if (!text || (!text.includes("http://") && !text.includes("https://"))) return [];
  const found: ToolWebSource[] = [];
  for (const match of text.matchAll(MARKDOWN_LINK_RE)) {
    if (match[1] === "!") continue;
    const url = normalizeWebSourceUrl(match[3] ?? "");
    if (!url) continue;
    const title = normalizeTitle(match[2], url);
    found.push(title ? { url, title } : { url });
  }
  for (const match of text.matchAll(BARE_URL_RE)) {
    const url = normalizeWebSourceUrl(match[0]);
    if (url) found.push({ url });
  }
  return mergeWebSources(found);
}

function readStringProp(record: Record<string, unknown>, keys: readonly string[]): string | undefined {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "string" && value.trim()) return value;
  }
  return undefined;
}

/** Extracts structured `{ url/uri/href/link, title/name? }` objects and text URLs from a tool payload. */
export function extractWebSourcesFromJson(value: unknown): ToolWebSource[] {
  const structured: ToolWebSource[] = [];
  const fromStrings: ToolWebSource[] = [];
  let visited = 0;

  const walk = (node: unknown, depth: number): void => {
    if (node == null || depth > MAX_JSON_DEPTH || visited >= MAX_JSON_NODES) return;
    visited += 1;
    if (typeof node === "string") {
      if (node.includes("http://") || node.includes("https://")) {
        fromStrings.push(...extractWebSourcesFromText(node));
      }
      return;
    }
    if (Array.isArray(node)) {
      for (const item of node) {
        walk(item, depth + 1);
        if (visited >= MAX_JSON_NODES) break;
      }
      return;
    }
    if (typeof node === "object") {
      const record = node as Record<string, unknown>;
      const rawUrl = readStringProp(record, URL_KEYS);
      if (rawUrl) {
        const url = normalizeWebSourceUrl(rawUrl);
        if (url) {
          const title = normalizeTitle(readStringProp(record, TITLE_KEYS), url);
          structured.push(title ? { url, title } : { url });
        }
      }
      for (const [key, child] of Object.entries(record)) {
        if (rawUrl && (URL_KEYS as readonly string[]).includes(key)) continue;
        walk(child, depth + 1);
        if (visited >= MAX_JSON_NODES) break;
      }
    }
  };

  walk(value, 0);
  return mergeWebSources(structured, fromStrings);
}

/** Recognizes web search and web fetch tool names across providers and MCP servers without matching local code search tools. */
export function isWebSearchToolName(label: string): boolean {
  const trimmed = label.trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();
  if (/^(websearch|webfetch|web_search|web_fetch|search_web|fetch_web|google_web_search|google_search|internet_search|online_search|fetch_url|read_url_content|search the web|open page|find on page)$/.test(lower)) {
    return true;
  }
  const normalized = lower.replace(/[^a-z0-9]+/g, " ").trim();
  return /\b(web search|search web|web fetch|fetch web|websearch|webfetch|google web search|google search|internet search|online search|tavily|perplexity|brave web search|exa search|firecrawl)\b/.test(normalized);
}
