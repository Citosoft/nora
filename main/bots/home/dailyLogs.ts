import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { isNodeError } from "@main/nodeErrors";
import {
  BOT_DAILY_LOG_ENTRY_MAX_CHARS,
  BOT_DAILY_LOGS_LIST_MAX,
  BOT_HOME_FILE_MAX_CHARS,
  botDailyLogDateSchema
} from "@shared/bots/home";
import type { BotDailyLogSummary } from "@shared/types/bots/home.types";
import type { BotDailyLogExcerpt, BotHomeMemoryHit } from "@main/types/bots/home.types";
import { BOT_MEMORY_SUBDIR, ensureRealSubdir, readOptionalRegularFile, writeFileAtomic } from "./paths";

const DAILY_LOG_MAX_BYTES = 128 * 1024;
const DAILY_LOG_FILE_PATTERN = /^(\d{4}-\d{2}-\d{2})\.md$/;

export function formatUtcDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function formatUtcTime(date: Date): string {
  return date.toISOString().slice(11, 16);
}

function previewOf(content: string): string {
  const lines = content.split(/\r?\n/).map((line) => line.trim()).filter((line) => line && !line.startsWith("#"));
  return (lines.at(-1) ?? "").slice(0, 400);
}

export async function listBotDailyLogs(localDir: string): Promise<BotDailyLogSummary[]> {
  const memoryDir = await ensureRealSubdir(localDir, [BOT_MEMORY_SUBDIR], false).catch(() => null);
  if (!memoryDir) return [];
  let names: string[];
  try {
    names = await readdir(memoryDir);
  } catch (error) {
    if (isNodeError(error) && (error.code === "ENOENT" || error.code === "ENOTDIR")) return [];
    throw error;
  }
  const dates = names
    .flatMap((name) => {
      const match = DAILY_LOG_FILE_PATTERN.exec(name);
      return match ? [match[1]] : [];
    })
    .sort((a, b) => b.localeCompare(a))
    .slice(0, BOT_DAILY_LOGS_LIST_MAX);

  const logs: BotDailyLogSummary[] = [];
  for (const date of dates) {
    const file = await readOptionalRegularFile(join(memoryDir, `${date}.md`), DAILY_LOG_MAX_BYTES);
    if (!file) continue;
    logs.push({ date, preview: previewOf(file.content), bytes: Buffer.byteLength(file.content, "utf8") });
  }
  return logs;
}

export async function readBotDailyLog(localDir: string, date: string): Promise<string | null> {
  const valid = botDailyLogDateSchema.parse(date);
  const memoryDir = await ensureRealSubdir(localDir, [BOT_MEMORY_SUBDIR], false).catch(() => null);
  if (!memoryDir) return null;
  const file = await readOptionalRegularFile(join(memoryDir, `${valid}.md`), DAILY_LOG_MAX_BYTES);
  return file ? file.content.slice(0, BOT_HOME_FILE_MAX_CHARS) : null;
}

export async function recentBotDailyLogs(localDir: string, now: Date, days = 2): Promise<BotDailyLogExcerpt[]> {
  const excerpts: BotDailyLogExcerpt[] = [];
  for (let offset = 0; offset < days; offset += 1) {
    const date = formatUtcDate(new Date(now.getTime() - offset * 86_400_000));
    const content = await readBotDailyLog(localDir, date);
    if (content?.trim()) excerpts.push({ date, content: content.trim() });
  }
  return excerpts;
}

export async function appendBotDailyLog(localDir: string, entry: string, now: Date, explicitDate?: string): Promise<{ date: string; line: string }> {
  const text = entry.trim().replace(/\r?\n+/g, " ").slice(0, BOT_DAILY_LOG_ENTRY_MAX_CHARS);
  if (!text) throw new Error("Daily log entry cannot be empty.");
  const date = explicitDate ? botDailyLogDateSchema.parse(explicitDate) : formatUtcDate(now);
  const memoryDir = await ensureRealSubdir(localDir, [BOT_MEMORY_SUBDIR], true);
  if (!memoryDir) throw new Error("Could not create bot memory directory.");
  const filePath = join(memoryDir, `${date}.md`);
  const existing = await readOptionalRegularFile(filePath, DAILY_LOG_MAX_BYTES);
  const line = `- [${formatUtcTime(now)} UTC] ${text}`;
  const header = `# ${date}\n\n`;
  const next = existing?.content.trim()
    ? `${existing.content.trimEnd()}\n${line}\n`
    : `${header}${line}\n`;
  await writeFileAtomic(filePath, next);
  return { date, line };
}

function queryTokens(query: string): string[] {
  return [...new Set((query.toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((word) => word.length >= 2))];
}

function scoreMarkdownLines(source: string, content: string, tokens: readonly string[]): BotHomeMemoryHit[] {
  const hits: BotHomeMemoryHit[] = [];
  let heading = "";
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith("#")) {
      heading = line.replace(/^#+\s*/, "").trim();
      continue;
    }
    const haystack = `${heading} ${line}`.toLocaleLowerCase();
    let score = 0;
    for (const token of tokens) {
      if (haystack.includes(token)) score += 1;
    }
    if (score > 0 || tokens.length === 0) {
      const cleaned = line.replace(/^[-*]\s+/, "");
      const label = heading && !cleaned.toLocaleLowerCase().includes(heading.toLocaleLowerCase())
        ? `${heading}: ${cleaned}` : cleaned;
      hits.push({ source, text: label.slice(0, 600), score: tokens.length ? score / tokens.length : 0.1 });
    }
  }
  return hits;
}

/** Searches `MEMORY.md` and recent daily logs (`memory/YYYY-MM-DD.md`) for `recall`. */
export async function searchBotMarkdownMemory(localDir: string, query: string, limit: number): Promise<BotHomeMemoryHit[]> {
  const tokens = queryTokens(query);
  const hits: BotHomeMemoryHit[] = [];
  const coreMemory = await readOptionalRegularFile(join(localDir, "MEMORY.md"), DAILY_LOG_MAX_BYTES);
  if (coreMemory?.content.trim()) {
    hits.push(...scoreMarkdownLines("MEMORY.md", coreMemory.content, tokens));
  }
  const logs = await listBotDailyLogs(localDir);
  for (const log of logs.slice(0, 30)) {
    const content = await readBotDailyLog(localDir, log.date);
    if (!content?.trim()) continue;
    hits.push(...scoreMarkdownLines(`memory/${log.date}.md`, content, tokens));
  }
  return hits
    .sort((a, b) => b.score - a.score || b.source.localeCompare(a.source))
    .slice(0, limit);
}
