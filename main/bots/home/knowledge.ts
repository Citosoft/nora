import { lstat, readdir, readFile, rm } from "node:fs/promises";
import { extname, join } from "node:path";
import { isNodeError } from "@main/nodeErrors";
import {
  BOT_KNOWLEDGE_EXTRACTED_MAX_CHARS,
  BOT_KNOWLEDGE_FILES_MAX,
  BOT_KNOWLEDGE_MAX_BYTES,
  botKnowledgeFileNameSchema
} from "@shared/bots/home";
import type { BotKnowledgeFile, BotKnowledgeMimeKind } from "@shared/types/bots/home.types";
import type { BotHomeMemoryHit } from "@main/types/bots/home.types";
import { ensureRealSubdir, writeBufferAtomic, writeFileAtomic } from "./paths";
import { extractPdfText } from "./pdfExtract";

export const BOT_KNOWLEDGE_SUBDIR = "knowledge";
const EXTRACTED_CACHE_SUBDIR = ".extracted";

const EXTENSION_KIND: Readonly<Record<string, BotKnowledgeMimeKind>> = {
  ".md": "markdown",
  ".markdown": "markdown",
  ".mdx": "markdown",
  ".txt": "text",
  ".log": "text",
  ".json": "json",
  ".jsonl": "json",
  ".yaml": "json",
  ".yml": "json",
  ".toml": "json",
  ".csv": "csv",
  ".tsv": "csv",
  ".pdf": "pdf",
  ".ts": "code",
  ".tsx": "code",
  ".js": "code",
  ".jsx": "code",
  ".mjs": "code",
  ".cjs": "code",
  ".py": "code",
  ".go": "code",
  ".rs": "code",
  ".java": "code",
  ".sql": "code",
  ".sh": "code",
  ".css": "code",
  ".html": "code",
  ".xml": "code"
};

export function knowledgeMimeKind(fileName: string): BotKnowledgeMimeKind {
  const ext = extname(fileName).toLowerCase();
  const kind = EXTENSION_KIND[ext];
  if (!kind) {
    throw new Error(`Unsupported knowledge file type "${ext || fileName}". Supported: Markdown, TXT, JSON, YAML, CSV, code files, and PDF.`);
  }
  return kind;
}

function previewOf(text: string): string {
  return text.replace(/\s+/g, " ").trim().slice(0, 300);
}

async function readExtractedText(knowledgeDir: string, fileName: string, mimeKind: BotKnowledgeMimeKind): Promise<string> {
  if (mimeKind === "pdf") {
    const cachePath = join(knowledgeDir, EXTRACTED_CACHE_SUBDIR, `${fileName}.txt`);
    try {
      return (await readFile(cachePath, "utf8")).slice(0, BOT_KNOWLEDGE_EXTRACTED_MAX_CHARS);
    } catch (error) {
      if (!isNodeError(error) || error.code !== "ENOENT") throw error;
    }
    const raw = await readFile(join(knowledgeDir, fileName));
    const extracted = await extractPdfText(raw);
    await writeFileAtomic(cachePath, extracted).catch(() => undefined);
    return extracted;
  }
  const raw = await readFile(join(knowledgeDir, fileName), "utf8");
  return raw.slice(0, BOT_KNOWLEDGE_EXTRACTED_MAX_CHARS);
}

export async function listBotKnowledge(localDir: string): Promise<BotKnowledgeFile[]> {
  const knowledgeDir = await ensureRealSubdir(localDir, [BOT_KNOWLEDGE_SUBDIR], false).catch(() => null);
  if (!knowledgeDir) return [];
  let entries;
  try {
    entries = await readdir(knowledgeDir, { withFileTypes: true });
  } catch (error) {
    if (isNodeError(error) && (error.code === "ENOENT" || error.code === "ENOTDIR")) return [];
    throw error;
  }
  const files: BotKnowledgeFile[] = [];
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    if (!entry.isFile() || entry.isSymbolicLink() || entry.name.startsWith(".")) continue;
    const valid = botKnowledgeFileNameSchema.safeParse(entry.name);
    if (!valid.success) continue;
    let mimeKind: BotKnowledgeMimeKind;
    try { mimeKind = knowledgeMimeKind(valid.data); } catch { continue; }
    try {
      const stat = await lstat(join(knowledgeDir, valid.data));
      if (!stat.isFile() || stat.isSymbolicLink() || stat.size > BOT_KNOWLEDGE_MAX_BYTES) continue;
      const text = await readExtractedText(knowledgeDir, valid.data, mimeKind);
      files.push({
        fileName: valid.data,
        mimeKind,
        bytes: stat.size,
        extractedChars: text.length,
        preview: previewOf(text),
        updatedAt: stat.mtime.toISOString()
      });
      if (files.length >= BOT_KNOWLEDGE_FILES_MAX) break;
    } catch {
      continue;
    }
  }
  return files;
}

export async function importBotKnowledge(localDir: string, fileName: string, data: Buffer): Promise<BotKnowledgeFile> {
  const validName = botKnowledgeFileNameSchema.parse(fileName);
  const mimeKind = knowledgeMimeKind(validName);
  if (data.byteLength === 0) throw new Error("Knowledge file is empty.");
  if (data.byteLength > BOT_KNOWLEDGE_MAX_BYTES) {
    throw new Error(`Knowledge files must be ${Math.round(BOT_KNOWLEDGE_MAX_BYTES / (1024 * 1024))} MB or smaller.`);
  }
  const existing = await listBotKnowledge(localDir);
  if (!existing.some((entry) => entry.fileName === validName) && existing.length >= BOT_KNOWLEDGE_FILES_MAX) {
    throw new Error(`A bot can have at most ${BOT_KNOWLEDGE_FILES_MAX} knowledge files.`);
  }
  const knowledgeDir = await ensureRealSubdir(localDir, [BOT_KNOWLEDGE_SUBDIR], true);
  if (!knowledgeDir) throw new Error("Could not create bot knowledge directory.");
  const extracted = mimeKind === "pdf"
    ? await extractPdfText(data)
    : data.toString("utf8").slice(0, BOT_KNOWLEDGE_EXTRACTED_MAX_CHARS);

  const filePath = join(knowledgeDir, validName);
  if (mimeKind === "pdf") {
    await writeBufferAtomic(filePath, data);
    const cacheDir = await ensureRealSubdir(knowledgeDir, [EXTRACTED_CACHE_SUBDIR], true);
    if (cacheDir) await writeFileAtomic(join(cacheDir, `${validName}.txt`), extracted);
  } else {
    await writeFileAtomic(filePath, extracted);
  }
  return {
    fileName: validName,
    mimeKind,
    bytes: data.byteLength,
    extractedChars: extracted.length,
    preview: previewOf(extracted),
    updatedAt: new Date().toISOString()
  };
}

export async function readBotKnowledge(localDir: string, fileName: string): Promise<string | null> {
  const validName = botKnowledgeFileNameSchema.parse(fileName);
  const mimeKind = knowledgeMimeKind(validName);
  const knowledgeDir = await ensureRealSubdir(localDir, [BOT_KNOWLEDGE_SUBDIR], false).catch(() => null);
  if (!knowledgeDir) return null;
  try {
    const stat = await lstat(join(knowledgeDir, validName));
    if (!stat.isFile() || stat.isSymbolicLink()) return null;
    return await readExtractedText(knowledgeDir, validName, mimeKind);
  } catch (error) {
    if (isNodeError(error) && error.code === "ENOENT") return null;
    throw error;
  }
}

export async function deleteBotKnowledge(localDir: string, fileName: string): Promise<boolean> {
  const validName = botKnowledgeFileNameSchema.parse(fileName);
  const knowledgeDir = await ensureRealSubdir(localDir, [BOT_KNOWLEDGE_SUBDIR], false).catch(() => null);
  if (!knowledgeDir) return false;
  let removed = false;
  try {
    await rm(join(knowledgeDir, validName));
    removed = true;
  } catch (error) {
    if (!isNodeError(error) || error.code !== "ENOENT") throw error;
  }
  await rm(join(knowledgeDir, EXTRACTED_CACHE_SUBDIR, `${validName}.txt`), { force: true }).catch(() => undefined);
  return removed;
}

export async function searchBotKnowledge(localDir: string, query: string, limit: number): Promise<BotHomeMemoryHit[]> {
  const tokens = [...new Set((query.toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((word) => word.length >= 2))];
  const files = await listBotKnowledge(localDir);
  const hits: BotHomeMemoryHit[] = [];
  for (const file of files) {
    const content = await readBotKnowledge(localDir, file.fileName).catch(() => null);
    if (!content?.trim()) continue;
    const paragraphs = content.split(/\n\s*\n/).map((block) => block.replace(/\s+/g, " ").trim()).filter(Boolean);
    for (const paragraph of paragraphs) {
      const lower = `${file.fileName} ${paragraph}`.toLocaleLowerCase();
      let matched = 0;
      for (const token of tokens) {
        if (lower.includes(token)) matched += 1;
      }
      if (matched > 0 || tokens.length === 0) {
        hits.push({
          source: `knowledge/${file.fileName}`,
          text: paragraph.slice(0, 600),
          score: tokens.length ? matched / tokens.length : 0.05
        });
      }
    }
  }
  return hits.sort((a, b) => b.score - a.score || a.source.localeCompare(b.source)).slice(0, limit);
}
