import { randomUUID } from "node:crypto";
import { lstat, mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { isNodeError } from "@main/nodeErrors";
import { botIdSchema } from "@shared/bots/contracts";
import { SHARED_BOT_DIRECTORY } from "@shared/bots/botFile";

export const GLOBAL_USER_FILE = "USER.md";
export const LOCAL_BOTS_SUBDIR = "bots";
export const BOT_MEMORY_SUBDIR = "memory";
export const BOT_SKILLS_SUBDIR = "skills";

export function localBotDirectory(noraRoot: string, botId: string): string {
  return join(noraRoot, LOCAL_BOTS_SUBDIR, botIdSchema.parse(botId));
}

export function sharedBotDirectory(workspacePath: string, botId: string): string {
  return join(workspacePath, ...SHARED_BOT_DIRECTORY.split("/"), botIdSchema.parse(botId));
}

export function globalUserFilePath(noraRoot: string): string {
  return join(noraRoot, GLOBAL_USER_FILE);
}

/** Ensures every segment under `baseDir` is a real directory (rejects symlinks that could escape the directory). */
export async function ensureRealSubdir(baseDir: string, segments: readonly string[], create: boolean): Promise<string | null> {
  let current = baseDir;
  if (create) await mkdir(baseDir, { recursive: true });
  for (const segment of segments) {
    current = join(current, segment);
    try {
      const info = await lstat(current);
      if (!info.isDirectory() || info.isSymbolicLink()) {
        throw new Error(`${segment} must be a regular directory`);
      }
    } catch (error) {
      if (!isNodeError(error) || error.code !== "ENOENT") throw error;
      if (!create) return null;
      await mkdir(current);
    }
  }
  return current;
}

export async function readOptionalRegularFile(filePath: string, maxBytes: number): Promise<{ content: string; updatedAt: string } | null> {
  try {
    const info = await lstat(filePath);
    if (!info.isFile() || info.isSymbolicLink()) return null;
    if (info.size > maxBytes) {
      const raw = await readFile(filePath, "utf8");
      return { content: raw.slice(0, maxBytes), updatedAt: info.mtime.toISOString() };
    }
    return { content: await readFile(filePath, "utf8"), updatedAt: info.mtime.toISOString() };
  } catch (error) {
    if (isNodeError(error) && (error.code === "ENOENT" || error.code === "ENOTDIR")) return null;
    throw error;
  }
}

export async function writeFileAtomic(filePath: string, content: string): Promise<void> {
  await writeBufferAtomic(filePath, Buffer.from(content, "utf8"));
}

export async function writeBufferAtomic(filePath: string, data: Buffer): Promise<void> {
  await mkdir(dirname(filePath), { recursive: true });
  const tempPath = `${filePath}.${randomUUID()}.tmp`;
  try {
    await writeFile(tempPath, data, { flag: "wx" });
    await rename(tempPath, filePath);
  } finally {
    await rm(tempPath, { force: true }).catch(() => undefined);
  }
}
