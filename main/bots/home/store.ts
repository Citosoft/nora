import { rm } from "node:fs/promises";
import { join } from "node:path";
import { isNodeError } from "@main/nodeErrors";
import {
  BOT_HOME_FILE_MAX_CHARS,
  BOT_HOME_FILE_META,
  BOT_HOME_FILES,
  botHomeFileNameSchema,
  isSharedBotHomeFile
} from "@shared/bots/home";
import type { BotDefinition } from "@shared/types/bots/bots.types";
import type { BotHomeEditableTarget, BotHomeFileName, BotHomeFileState, BotHomeSnapshot } from "@shared/types/bots/home.types";
import type { BotHomeStore, BotHomeStoreDeps } from "@main/types/bots/home.types";
import { appendBotDailyLog, listBotDailyLogs, readBotDailyLog, recentBotDailyLogs, searchBotMarkdownMemory } from "./dailyLogs";
import { deleteBotKnowledge, importBotKnowledge, listBotKnowledge, readBotKnowledge, searchBotKnowledge } from "./knowledge";
import { globalUserFilePath, localBotDirectory, readOptionalRegularFile, sharedBotDirectory, writeFileAtomic } from "./paths";
import { deleteBotHomeSkill, listBotHomeSkills, saveBotHomeSkill } from "./skills";

const FILE_MAX_BYTES = BOT_HOME_FILE_MAX_CHARS * 2;

/**
 * Owns each bot's file-backed home directory (`~/.nora/bots/<id>/`) plus shared repo files
 * (`.nora/bots/<id>/` for workspace-shared bots) and the shared global user profile (`~/.nora/USER.md`).
 * Personal files (`MEMORY.md`, `USER.md`, `memory/YYYY-MM-DD.md`) always stay local on this machine.
 */
export function createBotHomeStore(deps: BotHomeStoreDeps): BotHomeStore {
  const now = deps.now ?? (() => new Date());
  const localDir = (botId: string): string => localBotDirectory(deps.noraRoot, botId);
  const sharedDir = (botId: string, sharedWorkspacePath: string): string => sharedBotDirectory(sharedWorkspacePath, botId);
  const globalUserPath = (): string => globalUserFilePath(deps.noraRoot);

  const fileLocation = (file: BotHomeFileName, sharedWorkspacePath: string | null): { dir: string; location: "local" | "shared" } => {
    if (sharedWorkspacePath && isSharedBotHomeFile(file)) {
      return { dir: sharedWorkspacePath, location: "shared" };
    }
    return { dir: "", location: "local" };
  };

  const resolveFilePath = (botId: string, file: BotHomeFileName, sharedWorkspacePath: string | null): { path: string; location: "local" | "shared" } => {
    const loc = fileLocation(file, sharedWorkspacePath);
    const dir = loc.location === "shared" && sharedWorkspacePath ? sharedDir(botId, sharedWorkspacePath) : localDir(botId);
    return { path: join(dir, file), location: loc.location };
  };

  const readHomeFileState = async (botId: string, file: BotHomeFileName, sharedWorkspacePath: string | null): Promise<BotHomeFileState> => {
    const resolved = resolveFilePath(botId, file, sharedWorkspacePath);
    const found = await readOptionalRegularFile(resolved.path, FILE_MAX_BYTES);
    // Fallback to local SOUL.md/TOOLS.md/etc. if shared repo only has the legacy single-file `.nora/bots/<id>.md`.
    if (!found && resolved.location === "shared") {
      const localFallback = await readOptionalRegularFile(join(localDir(botId), file), FILE_MAX_BYTES);
      if (localFallback) {
        return { name: file, exists: true, content: localFallback.content.slice(0, BOT_HOME_FILE_MAX_CHARS), updatedAt: localFallback.updatedAt, location: "local" };
      }
    }
    return {
      name: file,
      exists: !!found,
      content: found ? found.content.slice(0, BOT_HOME_FILE_MAX_CHARS) : "",
      updatedAt: found?.updatedAt ?? null,
      location: resolved.location
    };
  };

  return {
    localDir,
    sharedDir,
    globalUserPath,
    async snapshot(botId, sharedWorkspacePath): Promise<BotHomeSnapshot> {
      const [globalUser, files, skills, dailyLogs, knowledge] = await Promise.all([
        readOptionalRegularFile(globalUserPath(), FILE_MAX_BYTES),
        Promise.all(BOT_HOME_FILES.map((file) => readHomeFileState(botId, file, sharedWorkspacePath))),
        listBotHomeSkills(localDir(botId), sharedWorkspacePath ? sharedDir(botId, sharedWorkspacePath) : null),
        listBotDailyLogs(localDir(botId)),
        listBotKnowledge(localDir(botId))
      ]);
      return {
        botId,
        localPath: localDir(botId),
        sharedPath: sharedWorkspacePath ? sharedDir(botId, sharedWorkspacePath) : null,
        globalUserPath: globalUserPath(),
        globalUserContent: globalUser ? globalUser.content.slice(0, BOT_HOME_FILE_MAX_CHARS) : "",
        files,
        skills,
        dailyLogs,
        knowledge
      };
    },
    async readFile(botId, target: BotHomeEditableTarget, sharedWorkspacePath): Promise<string | null> {
      if (target === "global-user") {
        const file = await readOptionalRegularFile(globalUserPath(), FILE_MAX_BYTES);
        return file ? file.content.slice(0, BOT_HOME_FILE_MAX_CHARS) : null;
      }
      const state = await readHomeFileState(botId, botHomeFileNameSchema.parse(target), sharedWorkspacePath);
      return state.exists ? state.content : null;
    },
    async writeFile(botId, target: BotHomeEditableTarget, content, sharedWorkspacePath): Promise<void> {
      const bounded = content.slice(0, BOT_HOME_FILE_MAX_CHARS);
      if (target === "global-user") {
        await writeFileAtomic(globalUserPath(), bounded);
        deps.onChanged?.(botId);
        return;
      }
      const file = botHomeFileNameSchema.parse(target);
      const resolved = resolveFilePath(botId, file, sharedWorkspacePath);
      await writeFileAtomic(resolved.path, bounded);
      deps.onChanged?.(botId);
    },
    async deleteFile(botId, file, sharedWorkspacePath): Promise<boolean> {
      const valid = botHomeFileNameSchema.parse(file);
      const resolved = resolveFilePath(botId, valid, sharedWorkspacePath);
      let deleted = false;
      for (const candidate of resolved.location === "shared" ? [resolved.path, join(localDir(botId), valid)] : [resolved.path]) {
        try {
          await rm(candidate);
          deleted = true;
        } catch (error) {
          if (!isNodeError(error) || error.code !== "ENOENT") throw error;
        }
      }
      if (deleted) deps.onChanged?.(botId);
      return deleted;
    },
    listSkills: (botId, sharedWorkspacePath) => listBotHomeSkills(localDir(botId), sharedWorkspacePath ? sharedDir(botId, sharedWorkspacePath) : null),
    async readSkill(botId, skillId, sharedWorkspacePath) {
      const skills = await listBotHomeSkills(localDir(botId), sharedWorkspacePath ? sharedDir(botId, sharedWorkspacePath) : null);
      return skills.find((skill) => skill.id === skillId) ?? null;
    },
    async saveSkill(botId, skillId, content, sharedWorkspacePath) {
      const targetDir = sharedWorkspacePath ? sharedDir(botId, sharedWorkspacePath) : localDir(botId);
      const location = sharedWorkspacePath ? "shared" : "local";
      const saved = await saveBotHomeSkill(targetDir, skillId, content, location);
      deps.onChanged?.(botId);
      return saved;
    },
    async deleteSkill(botId, skillId, sharedWorkspacePath) {
      let deleted = false;
      if (sharedWorkspacePath) {
        deleted = (await deleteBotHomeSkill(sharedDir(botId, sharedWorkspacePath), skillId)) || deleted;
      }
      deleted = (await deleteBotHomeSkill(localDir(botId), skillId)) || deleted;
      if (deleted) deps.onChanged?.(botId);
      return deleted;
    },
    listDailyLogs: (botId) => listBotDailyLogs(localDir(botId)),
    readDailyLog: (botId, date) => readBotDailyLog(localDir(botId), date),
    recentDailyLogs: (botId, days = 2) => recentBotDailyLogs(localDir(botId), now(), days),
    async appendDailyLog(botId, entry, date) {
      const written = await appendBotDailyLog(localDir(botId), entry, now(), date);
      deps.onChanged?.(botId);
      return written;
    },
    listKnowledge: (botId) => listBotKnowledge(localDir(botId)),
    async importKnowledge(botId, fileName, data) {
      const saved = await importBotKnowledge(localDir(botId), fileName, data);
      deps.onChanged?.(botId);
      return saved;
    },
    readKnowledge: (botId, fileName) => readBotKnowledge(localDir(botId), fileName),
    async deleteKnowledge(botId, fileName) {
      const removed = await deleteBotKnowledge(localDir(botId), fileName);
      if (removed) deps.onChanged?.(botId);
      return removed;
    },
    async searchMarkdownMemory(botId, query, limit) {
      const [markdownHits, knowledgeHits] = await Promise.all([
        searchBotMarkdownMemory(localDir(botId), query, limit),
        searchBotKnowledge(localDir(botId), query, limit)
      ]);
      return [...markdownHits, ...knowledgeHits]
        .sort((a, b) => b.score - a.score || b.source.localeCompare(a.source))
        .slice(0, limit);
    },
    async syncFromBotSave(bot: BotDefinition, sharedWorkspacePath, options = {}): Promise<void> {
      const soulTarget = resolveFilePath(bot.id, "SOUL.md", sharedWorkspacePath);
      const existingSoul = await readOptionalRegularFile(soulTarget.path, FILE_MAX_BYTES);
      const desiredSoul = bot.instructions.trim();
      if (desiredSoul && (!existingSoul || existingSoul.content.trim() !== desiredSoul)) {
        await writeFileAtomic(soulTarget.path, `${desiredSoul}\n`);
      } else if (!desiredSoul && !existingSoul) {
        // Ensure the local bot home folder exists even for a newly created minimal bot.
        const starter = `# ${bot.name}\n\n${bot.role ? `${bot.role}\n` : ""}`;
        await writeFileAtomic(soulTarget.path, starter);
      }
      if (options.seedBootstrap) {
        const bootstrapTarget = resolveFilePath(bot.id, "BOOTSTRAP.md", sharedWorkspacePath);
        const existingBootstrap = await readOptionalRegularFile(bootstrapTarget.path, FILE_MAX_BYTES);
        if (!existingBootstrap) {
          await writeFileAtomic(bootstrapTarget.path, BOT_HOME_FILE_META["BOOTSTRAP.md"].starter);
        }
      }
      deps.onChanged?.(bot.id);
    }
  };
}
