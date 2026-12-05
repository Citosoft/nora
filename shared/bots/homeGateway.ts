import { z } from "zod";
import { botIdSchema } from "./contracts";
import {
  BOT_HOME_FILE_MAX_CHARS,
  BOT_KNOWLEDGE_MAX_BYTES,
  BOT_SKILL_CONTENT_MAX_CHARS,
  botDailyLogDateSchema,
  botHomeFileNameSchema,
  botHomeSnapshotSchema,
  botKnowledgeFileNameSchema,
  botSkillIdSchema
} from "./home";

export const botHomeChannel = "bot-home:request";
export const botHomeChangedChannel = "bot-home:changed";

const workspaceIdField = z.string().min(1).max(512).nullable();

export const botHomeRequestSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("read"), botId: botIdSchema, workspaceId: workspaceIdField }).strict(),
  z.object({
    kind: z.literal("write-file"),
    botId: botIdSchema,
    workspaceId: workspaceIdField,
    file: z.union([botHomeFileNameSchema, z.literal("global-user")]),
    content: z.string().max(BOT_HOME_FILE_MAX_CHARS)
  }).strict(),
  z.object({
    kind: z.literal("delete-file"),
    botId: botIdSchema,
    workspaceId: workspaceIdField,
    file: botHomeFileNameSchema
  }).strict(),
  z.object({
    kind: z.literal("save-skill"),
    botId: botIdSchema,
    workspaceId: workspaceIdField,
    skillId: botSkillIdSchema,
    content: z.string().trim().min(1).max(BOT_SKILL_CONTENT_MAX_CHARS)
  }).strict(),
  z.object({
    kind: z.literal("delete-skill"),
    botId: botIdSchema,
    workspaceId: workspaceIdField,
    skillId: botSkillIdSchema
  }).strict(),
  z.object({
    kind: z.literal("read-daily-log"),
    botId: botIdSchema,
    workspaceId: workspaceIdField,
    date: botDailyLogDateSchema
  }).strict(),
  z.object({
    kind: z.literal("import-knowledge"),
    botId: botIdSchema,
    workspaceId: workspaceIdField,
    fileName: botKnowledgeFileNameSchema,
    /** UTF-8 text or base64 binary payload (for PDFs). */
    content: z.string().max(Math.ceil(BOT_KNOWLEDGE_MAX_BYTES * 1.4)),
    encoding: z.enum(["utf8", "base64"]).default("utf8")
  }).strict(),
  z.object({
    kind: z.literal("read-knowledge"),
    botId: botIdSchema,
    workspaceId: workspaceIdField,
    fileName: botKnowledgeFileNameSchema
  }).strict(),
  z.object({
    kind: z.literal("delete-knowledge"),
    botId: botIdSchema,
    workspaceId: workspaceIdField,
    fileName: botKnowledgeFileNameSchema
  }).strict(),
  z.object({
    kind: z.literal("open-folder"),
    botId: botIdSchema,
    workspaceId: workspaceIdField,
    target: z.enum(["local", "shared"]).optional()
  }).strict()
]);

export const botHomeReplySchema = z.discriminatedUnion("ok", [
  z.object({
    ok: z.literal(true),
    snapshot: botHomeSnapshotSchema,
    dailyLogContent: z.string().optional(),
    knowledgeContent: z.string().optional()
  }).strict(),
  z.object({ ok: z.literal(false), message: z.string().min(1) }).strict()
]);

export const botHomeChangedSchema = z.object({ botId: botIdSchema }).strict();
