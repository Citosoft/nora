import type { z } from "zod";
import type {
  BOT_HOME_FILES,
  BOT_KNOWLEDGE_MIME_KINDS,
  botDailyLogSummarySchema,
  botHomeFileNameSchema,
  botHomeFileStateSchema,
  botHomeSnapshotSchema,
  botKnowledgeFileSchema,
  botSkillSummarySchema
} from "@shared/bots/home";

export type BotHomeFileName = (typeof BOT_HOME_FILES)[number];
export type BotHomeFileState = z.infer<typeof botHomeFileStateSchema>;
export type BotSkillSummary = z.infer<typeof botSkillSummarySchema>;
export type BotDailyLogSummary = z.infer<typeof botDailyLogSummarySchema>;
export type BotKnowledgeMimeKind = (typeof BOT_KNOWLEDGE_MIME_KINDS)[number];
export type BotKnowledgeFile = z.infer<typeof botKnowledgeFileSchema>;
export type BotHomeSnapshot = z.infer<typeof botHomeSnapshotSchema>;
export type BotHomeEditableTarget = BotHomeFileName | "global-user";
export type ParsedBotHomeFileName = z.infer<typeof botHomeFileNameSchema>;
