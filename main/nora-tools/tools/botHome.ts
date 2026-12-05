import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { NORA_TOOLS } from "@shared/nora-tools/catalog";
import {
  BOT_DAILY_LOG_ENTRY_MAX_CHARS,
  BOT_HOME_FILE_MAX_CHARS,
  botDailyLogDateSchema,
  botHomeFileNameSchema,
  botKnowledgeFileNameSchema,
  botSkillIdSchema
} from "@shared/bots/home";
import type { NoraToolContext, NoraToolDeps } from "@main/types/nora-tools/noraTools.types";
import { runTool } from "./result";

const dailyLogTargetSchema = z.string().regex(/^memory\/\d{4}-\d{2}-\d{2}\.md$/);

export function registerBotHomeTools(server: McpServer, context: NoraToolContext, deps: NoraToolDeps): void {
  const botHome = deps.botHome;

  server.registerTool("read_bot_file", {
    ...NORA_TOOLS.read_bot_file,
    inputSchema: {
      file: z.union([botHomeFileNameSchema, dailyLogTargetSchema])
        .describe("Standard bot home file (SOUL.md, USER.md, MEMORY.md, TOOLS.md, HEARTBEAT.md, BOOTSTRAP.md) or memory/YYYY-MM-DD.md")
    },
    annotations: { readOnlyHint: true, openWorldHint: false }
  }, (input) => runTool(() => botHome.readFile(input.file as Parameters<typeof botHome.readFile>[0], context)));

  server.registerTool("write_bot_file", {
    ...NORA_TOOLS.write_bot_file,
    inputSchema: {
      file: botHomeFileNameSchema.describe("Which bot home file to create, replace, or delete"),
      content: z.string().max(BOT_HOME_FILE_MAX_CHARS).optional().describe("Full Markdown content to write (omit when delete is true)"),
      delete: z.boolean().optional().describe("Set true to delete an optional file such as BOOTSTRAP.md once onboarding is complete")
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }
  }, (input) => runTool(() => botHome.writeFile({
    file: input.file,
    ...(input.content !== undefined ? { content: input.content } : {}),
    ...(input.delete !== undefined ? { delete: input.delete } : {})
  }, context)));

  server.registerTool("read_bot_skill", {
    ...NORA_TOOLS.read_bot_skill,
    inputSchema: {
      skill_id: botSkillIdSchema.describe("Skill id from your installed bot skills list")
    },
    annotations: { readOnlyHint: true, openWorldHint: false }
  }, (input) => runTool(() => botHome.readSkill(input.skill_id, context)));

  server.registerTool("read_bot_knowledge", {
    ...NORA_TOOLS.read_bot_knowledge,
    inputSchema: {
      file_name: botKnowledgeFileNameSchema.describe("File name from your attached knowledge files list")
    },
    annotations: { readOnlyHint: true, openWorldHint: false }
  }, (input) => runTool(() => botHome.readKnowledge(input.file_name, context)));

  server.registerTool("append_daily_log", {
    ...NORA_TOOLS.append_daily_log,
    inputSchema: {
      entry: z.string().trim().min(1).max(BOT_DAILY_LOG_ENTRY_MAX_CHARS).describe("Concise one-line episodic summary of what happened or was decided"),
      date: botDailyLogDateSchema.optional().describe("Optional YYYY-MM-DD date; defaults to today (UTC)")
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false }
  }, (input) => runTool(() => botHome.appendDailyLog({
    entry: input.entry,
    ...(input.date ? { date: input.date } : {})
  }, context)));
}
