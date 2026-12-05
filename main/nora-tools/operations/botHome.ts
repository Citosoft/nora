import { findEffectiveBot } from "@shared/bots/catalog";
import { BOT_INSTRUCTIONS_MAX } from "@shared/bots/contracts";
import { BOT_HOME_FILE_MAX_CHARS, botDailyLogDateSchema, botHomeFileNameSchema, botKnowledgeFileNameSchema, botSkillIdSchema } from "@shared/bots/home";
import type { NoraBotHomeOperations, NoraToolContext } from "@main/types/nora-tools/noraTools.types";
import type { NoraToolOperationOptions } from "@main/types/nora-tools/operations.types";

const DAILY_LOG_TARGET = /^memory\/(\d{4}-\d{2}-\d{2})\.md$/;

function requireBotContext(context: NoraToolContext): { botId: string; workspaceId: string } {
  const bot = context.conversation.bot;
  if (context.audience !== "bot" || !bot) {
    throw new Error("Bot home tools are only available inside a bot's own thread.");
  }
  return { botId: bot.botId, workspaceId: context.conversation.workspace.projectId };
}

function sharedWorkspacePathFor(options: NoraToolOperationOptions, workspaceId: string, botId: string): string | null {
  const boot = options.boot();
  const bot = findEffectiveBot(boot.personalization.bots, workspaceId, boot.sharedBots, botId);
  if (!bot || bot.scope.kind !== "workspace" || bot.scope.storage !== "shared") return null;
  const targetWorkspaceId = bot.scope.workspaceId;
  const workspace = boot.workspaces.find((entry) => entry.id === targetWorkspaceId);
  return workspace?.workspace.path ?? null;
}

function unavailable(): never {
  throw new Error("Bot home files are unavailable in this environment.");
}

export function createBotHomeOperations(options: NoraToolOperationOptions): NoraBotHomeOperations {
  const store = options.botHome;
  return {
    async readFile(target, context) {
      if (!store) unavailable();
      const { botId, workspaceId } = requireBotContext(context);
      const dailyMatch = DAILY_LOG_TARGET.exec(target);
      if (dailyMatch) {
        const date = botDailyLogDateSchema.parse(dailyMatch[1]);
        const content = await store.readDailyLog(botId, date);
        return content ? content : `No daily log exists yet for ${date}.`;
      }
      const file = botHomeFileNameSchema.parse(target);
      const sharedPath = sharedWorkspacePathFor(options, workspaceId, botId);
      const content = await store.readFile(botId, file, sharedPath);
      return content !== null ? content : `${file} does not exist yet in your bot home.`;
    },
    async writeFile(input, context) {
      if (!store) unavailable();
      const { botId, workspaceId } = requireBotContext(context);
      const file = botHomeFileNameSchema.parse(input.file);
      const sharedPath = sharedWorkspacePathFor(options, workspaceId, botId);
      if (input.delete) {
        const removed = await store.deleteFile(botId, file, sharedPath);
        return removed ? `Removed ${file} from your bot home.` : `${file} did not exist in your bot home.`;
      }
      const content = (input.content ?? "").slice(0, BOT_HOME_FILE_MAX_CHARS);
      await store.writeFile(botId, file, content, sharedPath);
      // Keep BotDefinition.instructions aligned when a bot updates its own SOUL.md.
      if (file === "SOUL.md") {
        const boot = options.boot();
        const existing = findEffectiveBot(boot.personalization.bots, workspaceId, boot.sharedBots, botId);
        if (existing) {
          const nextInstructions = content.trim().slice(0, BOT_INSTRUCTIONS_MAX);
          if (existing.instructions !== nextInstructions) {
            await options.saveBot({ ...existing, instructions: nextInstructions }, existing.scope);
          }
        }
      }
      return `Saved ${file} (${content.length.toLocaleString()} characters) in your bot home.`;
    },
    async readSkill(skillId, context) {
      if (!store) unavailable();
      const { botId, workspaceId } = requireBotContext(context);
      const id = botSkillIdSchema.parse(skillId);
      const sharedPath = sharedWorkspacePathFor(options, workspaceId, botId);
      const skill = await store.readSkill(botId, id, sharedPath);
      if (!skill) {
        const available = await store.listSkills(botId, sharedPath);
        const list = available.length ? ` Available skills: ${available.map((entry) => entry.id).join(", ")}.` : " You have no installed skills yet.";
        throw new Error(`No bot skill named "${id}" was found.${list}`);
      }
      return `# Skill: ${skill.name} (${skill.id})\n\n${skill.content}`;
    },
    async readKnowledge(fileName, context) {
      if (!store) unavailable();
      const { botId } = requireBotContext(context);
      const valid = botKnowledgeFileNameSchema.parse(fileName);
      const content = await store.readKnowledge(botId, valid);
      if (content === null) {
        const available = await store.listKnowledge(botId);
        const list = available.length ? ` Available knowledge files: ${available.map((entry) => entry.fileName).join(", ")}.` : " You have no attached knowledge files yet.";
        throw new Error(`No knowledge file named "${valid}" was found.${list}`);
      }
      return `# Knowledge: ${valid}\n\n${content}`;
    },
    async appendDailyLog(input, context) {
      if (!store) unavailable();
      const { botId } = requireBotContext(context);
      const result = await store.appendDailyLog(botId, input.entry, input.date);
      return `Appended to memory/${result.date}.md: ${result.line}`;
    }
  };
}
