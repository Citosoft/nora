import type { BotDefinition } from "@shared/types/bots/bots.types";
import type {
  BotDailyLogSummary,
  BotHomeEditableTarget,
  BotHomeFileName,
  BotHomeSnapshot,
  BotKnowledgeFile,
  BotSkillSummary
} from "@shared/types/bots/home.types";

export interface BotHomeMemoryHit {
  /** Relative source label, e.g. `MEMORY.md` or `memory/2026-12-03.md`. */
  source: string;
  text: string;
  score: number;
}

export interface BotDailyLogExcerpt {
  date: string;
  content: string;
}

export interface BotHomeStoreDeps {
  /** Root directory containing `~/.nora/USER.md` and `~/.nora/bots/<id>/` (typically `getNoraRoot()`). */
  noraRoot: string;
  now?: () => Date;
  onChanged?: (botId: string) => void;
}

export interface BotHomeStore {
  localDir(botId: string): string;
  sharedDir(botId: string, sharedWorkspacePath: string): string;
  globalUserPath(): string;
  snapshot(botId: string, sharedWorkspacePath: string | null): Promise<BotHomeSnapshot>;
  readFile(botId: string, target: BotHomeEditableTarget, sharedWorkspacePath: string | null): Promise<string | null>;
  writeFile(botId: string, target: BotHomeEditableTarget, content: string, sharedWorkspacePath: string | null): Promise<void>;
  deleteFile(botId: string, file: BotHomeFileName, sharedWorkspacePath: string | null): Promise<boolean>;
  listSkills(botId: string, sharedWorkspacePath: string | null): Promise<BotSkillSummary[]>;
  readSkill(botId: string, skillId: string, sharedWorkspacePath: string | null): Promise<BotSkillSummary | null>;
  saveSkill(botId: string, skillId: string, content: string, sharedWorkspacePath: string | null): Promise<BotSkillSummary>;
  deleteSkill(botId: string, skillId: string, sharedWorkspacePath: string | null): Promise<boolean>;
  listDailyLogs(botId: string): Promise<BotDailyLogSummary[]>;
  readDailyLog(botId: string, date: string): Promise<string | null>;
  recentDailyLogs(botId: string, days?: number): Promise<BotDailyLogExcerpt[]>;
  appendDailyLog(botId: string, entry: string, date?: string): Promise<{ date: string; line: string }>;
  listKnowledge(botId: string): Promise<BotKnowledgeFile[]>;
  importKnowledge(botId: string, fileName: string, data: Buffer): Promise<BotKnowledgeFile>;
  readKnowledge(botId: string, fileName: string): Promise<string | null>;
  deleteKnowledge(botId: string, fileName: string): Promise<boolean>;
  searchMarkdownMemory(botId: string, query: string, limit: number): Promise<BotHomeMemoryHit[]>;
  syncFromBotSave(bot: BotDefinition, sharedWorkspacePath: string | null, options?: { seedBootstrap?: boolean }): Promise<void>;
}

export interface BotHomeContextBundle {
  /** Stable fingerprint of the assembled home context for cache-friendly delta tracking. */
  fingerprint: string;
  /** Section map (`SOUL.md`, `USER.md`, `MEMORY.md`, `TOOLS.md`, `BOOTSTRAP.md`, `skills`, `daily-logs`) for targeted diffs. */
  sections: ReadonlyMap<string, string>;
  /** Full rendered system-prompt guidance block for a fresh thread. */
  guidance: string | null;
}

export interface BotHomeDeliveryForRun {
  guidance: string | null;
  turnUpdate: string | null;
}

export interface BotHomeDelivery {
  forRun(conversationId: string, bundle: BotHomeContextBundle | null): BotHomeDeliveryForRun;
  peek(conversationId: string, bundle: BotHomeContextBundle | null): BotHomeDeliveryForRun;
}
