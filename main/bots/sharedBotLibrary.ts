import { lstat, mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { isNodeError } from "@main/nodeErrors";
import {
  parseSharedBotDirectory,
  parseSharedBotFile,
  serializeSharedBotDirectoryConfig,
  serializeSharedBotFile,
  SHARED_BOT_CONFIG_FILE,
  SHARED_BOT_DIRECTORY,
  SHARED_BOT_EXTENSION,
  SHARED_BOT_MAX_BYTES,
  sharedBotFileName
} from "@shared/bots/botFile";
import type { BotDefinition, BotFileProblem, SharedBotSet } from "@shared/types/bots/bots.types";
import type { NativeWorkspace } from "@shared/types/personalization/workspaces.types";
import type { SharedBotLibrary } from "@main/types/bots/sharedBots.types";

const MAX_BOT_FILES = 200;
const SOUL_FILE = "SOUL.md";

/** The bot directory must be a real directory inside the workspace; a symlink could point outside it. */
async function botDirectory(workspace: NativeWorkspace, create: boolean): Promise<string | null> {
  const root = workspace.workspace.path;
  let current = root;
  for (const segment of SHARED_BOT_DIRECTORY.split("/")) {
    current = join(current, segment);
    try {
      const info = await lstat(current);
      if (!info.isDirectory() || info.isSymbolicLink()) throw new Error(`${SHARED_BOT_DIRECTORY} must be a regular directory in this workspace`);
    } catch (error) {
      if (!isNodeError(error) || error.code !== "ENOENT") throw error;
      if (!create) return null;
      await mkdir(current);
    }
  }
  return current;
}

async function atomicWrite(target: string, content: string): Promise<void> {
  const temporary = `${target}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, content, { flag: "wx" });
    await rename(temporary, target);
  } finally {
    await rm(temporary, { force: true });
  }
}

async function readSet(workspace: NativeWorkspace): Promise<SharedBotSet> {
  const bots: BotDefinition[] = [];
  const problems: BotFileProblem[] = [];
  const seenIds = new Set<string>();
  const set = { workspaceId: workspace.id, bots, problems };
  // A missing or unreadable workspace reports a problem instead of failing every other workspace's bots.
  let directory: string | null;
  let entries: string[];
  try {
    directory = await botDirectory(workspace, false);
    if (!directory) return set;
    entries = (await readdir(directory)).sort().slice(0, MAX_BOT_FILES);
  } catch (error) {
    if (isNodeError(error) && (error.code === "ENOENT" || error.code === "ENOTDIR")) return set;
    problems.push({ file: SHARED_BOT_DIRECTORY, message: error instanceof Error ? error.message : "Bot files could not be read" });
    return set;
  }
  // Directory-backed bots (`.nora/bots/<id>/bot.json` + `SOUL.md`) take precedence over single-file `.nora/bots/<id>.md`.
  for (const name of entries) {
    if (name.startsWith(".") || name.endsWith(SHARED_BOT_EXTENSION)) continue;
    const entryPath = join(directory, name);
    try {
      const info = await lstat(entryPath);
      if (!info.isDirectory() || info.isSymbolicLink()) continue;
      const configPath = join(entryPath, SHARED_BOT_CONFIG_FILE);
      let configStat;
      try {
        configStat = await lstat(configPath);
      } catch (error) {
        if (isNodeError(error) && error.code === "ENOENT") continue;
        throw error;
      }
      const file = `${SHARED_BOT_DIRECTORY}/${name}/${SHARED_BOT_CONFIG_FILE}`;
      if (!configStat.isFile() || configStat.isSymbolicLink()) {
        problems.push({ file, message: "Bot config must be a regular file" });
        continue;
      }
      if (configStat.size > SHARED_BOT_MAX_BYTES) {
        problems.push({ file, message: "Bot files must be 128 KB or smaller" });
        continue;
      }
      const configJson = await readFile(configPath, "utf8");
      const soulPath = join(entryPath, SOUL_FILE);
      let soulText = "";
      try {
        const soulStat = await lstat(soulPath);
        if (soulStat.isFile() && !soulStat.isSymbolicLink()) {
          soulText = (await readFile(soulPath, "utf8")).slice(0, SHARED_BOT_MAX_BYTES);
        }
      } catch (error) {
        if (!isNodeError(error) || error.code !== "ENOENT") throw error;
      }
      const parsed = parseSharedBotDirectory(name, configJson, soulText, workspace.id);
      if (parsed.ok) {
        seenIds.add(parsed.bot.id);
        bots.push(parsed.bot);
      } else {
        problems.push({ file, message: parsed.message });
      }
    } catch (error) {
      problems.push({ file: `${SHARED_BOT_DIRECTORY}/${name}`, message: error instanceof Error ? error.message : "This bot directory could not be read" });
    }
  }
  for (const name of entries.filter((entry) => entry.endsWith(SHARED_BOT_EXTENSION))) {
    const file = `${SHARED_BOT_DIRECTORY}/${name}`;
    try {
      const info = await lstat(join(directory, name));
      if (!info.isFile()) { problems.push({ file, message: "Bot files must be regular files" }); continue; }
      if (info.size > SHARED_BOT_MAX_BYTES) { problems.push({ file, message: "Bot files must be 128 KB or smaller" }); continue; }
      const parsed = parseSharedBotFile(name, await readFile(join(directory, name), "utf8"), workspace.id);
      if (parsed.ok) {
        if (!seenIds.has(parsed.bot.id)) bots.push(parsed.bot);
      } else {
        problems.push({ file, message: parsed.message });
      }
    } catch (error) { problems.push({ file, message: error instanceof Error ? error.message : "This bot file could not be read" }); }
  }
  return set;
}

export function createSharedBotLibrary(): SharedBotLibrary {
  let sets: SharedBotSet[] = [];
  return {
    list: () => structuredClone(sets),
    async refresh(workspaces) { sets = await Promise.all(workspaces.map(readSet)); },
    async write(workspace, bot) {
      const directory = await botDirectory(workspace, true);
      if (!directory) throw new Error("The workspace bot directory could not be created");
      const botFolder = join(directory, bot.id);
      let folderExists = false;
      try {
        const info = await lstat(botFolder);
        if (info.isSymbolicLink()) throw new Error(`${SHARED_BOT_DIRECTORY}/${bot.id} must be a regular directory`);
        folderExists = info.isDirectory();
      } catch (error) {
        if (!isNodeError(error) || error.code !== "ENOENT") throw error;
      }
      if (folderExists) {
        await atomicWrite(join(botFolder, SHARED_BOT_CONFIG_FILE), serializeSharedBotDirectoryConfig(bot));
        await atomicWrite(join(botFolder, SOUL_FILE), `${bot.instructions.trim()}\n`);
        return;
      }
      await atomicWrite(join(directory, sharedBotFileName(bot.id)), serializeSharedBotFile(bot));
    },
    async remove(workspace, botId) {
      const directory = await botDirectory(workspace, false);
      if (!directory) return;
      await rm(join(directory, sharedBotFileName(botId)), { force: true });
      await rm(join(directory, botId), { recursive: true, force: true });
    }
  };
}
