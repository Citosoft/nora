import { z } from "zod";
import { botIdSchema } from "./contracts";

/**
 * Standard Markdown files in a bot's home directory (`~/.nora/bots/<id>/` or shared `.nora/bots/<id>/`).
 * Follows the common SOUL.md / MEMORY.md / USER.md / TOOLS.md / HEARTBEAT.md / BOOTSTRAP.md convention.
 */
export const BOT_HOME_FILES = ["SOUL.md", "USER.md", "MEMORY.md", "TOOLS.md", "HEARTBEAT.md", "BOOTSTRAP.md"] as const;
/** Shared repo-safe bot files (never personal memory or user profile). */
export const SHARED_BOT_HOME_FILES = ["SOUL.md", "TOOLS.md", "HEARTBEAT.md", "BOOTSTRAP.md"] as const;
/** Local-only bot files (kept on this machine, never written into a shared Git repository). */
export const LOCAL_BOT_HOME_FILES = ["USER.md", "MEMORY.md"] as const;

export const BOT_HOME_FILE_MAX_CHARS = 64_000;
export const BOT_SKILL_CONTENT_MAX_CHARS = 32_000;
export const BOT_DAILY_LOG_ENTRY_MAX_CHARS = 4_000;
export const BOT_SKILLS_MAX = 64;
export const BOT_DAILY_LOGS_LIST_MAX = 60;
export const BOT_KNOWLEDGE_FILES_MAX = 50;
export const BOT_KNOWLEDGE_MAX_BYTES = 10 * 1024 * 1024;
export const BOT_KNOWLEDGE_EXTRACTED_MAX_CHARS = 200_000;

export const BOT_KNOWLEDGE_MIME_KINDS = ["markdown", "text", "json", "csv", "code", "pdf"] as const;
export const botKnowledgeFileNameSchema = z.string().trim().min(1).max(160)
  .refine((name) => !/[\\/]/.test(name) && name !== "." && name !== ".." && !name.startsWith("."), "Knowledge file names cannot include path separators");

export const botKnowledgeFileSchema = z.object({
  fileName: botKnowledgeFileNameSchema,
  mimeKind: z.enum(BOT_KNOWLEDGE_MIME_KINDS),
  bytes: z.number().int().nonnegative(),
  extractedChars: z.number().int().nonnegative(),
  preview: z.string().max(300),
  updatedAt: z.string().datetime().nullable()
}).strict();

export const botHomeFileNameSchema = z.enum(BOT_HOME_FILES);
export const botSkillIdSchema = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Skill ids are lowercase words joined by hyphens").max(64);
export const botDailyLogDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Dates use YYYY-MM-DD");

export const botHomeFileStateSchema = z.object({
  name: botHomeFileNameSchema,
  exists: z.boolean(),
  content: z.string().max(BOT_HOME_FILE_MAX_CHARS),
  updatedAt: z.string().datetime().nullable(),
  /** Shared workspace bots store repo-safe files in `.nora/bots/<id>/` and personal files locally. */
  location: z.enum(["local", "shared"])
}).strict();

export const botSkillSummarySchema = z.object({
  id: botSkillIdSchema,
  name: z.string().trim().min(1).max(100),
  description: z.string().max(400),
  content: z.string().max(BOT_SKILL_CONTENT_MAX_CHARS),
  location: z.enum(["local", "shared"]),
  updatedAt: z.string().datetime().nullable()
}).strict();

export const botDailyLogSummarySchema = z.object({
  date: botDailyLogDateSchema,
  preview: z.string().max(400),
  bytes: z.number().int().nonnegative()
}).strict();

export const botHomeSnapshotSchema = z.object({
  botId: botIdSchema,
  /** Local bot home directory (`~/.nora/bots/<id>`). */
  localPath: z.string().min(1),
  /** Shared repository directory (`.nora/bots/<id>`) when the bot is workspace-shared; null otherwise. */
  sharedPath: z.string().min(1).nullable(),
  /** Global `~/.nora/USER.md` shared across all bots. */
  globalUserPath: z.string().min(1),
  globalUserContent: z.string().max(BOT_HOME_FILE_MAX_CHARS),
  files: z.array(botHomeFileStateSchema),
  skills: z.array(botSkillSummarySchema),
  dailyLogs: z.array(botDailyLogSummarySchema),
  knowledge: z.array(botKnowledgeFileSchema).default([])
}).strict();

/** Human-readable descriptions and starter content for each standard bot home file. */
export const BOT_HOME_FILE_META: Readonly<Record<(typeof BOT_HOME_FILES)[number], { label: string; description: string; placeholder: string; starter: string }>> = {
  "SOUL.md": {
    label: "Soul",
    description: "Who this bot is: persona, voice, core values, operating principles and hard boundaries.",
    placeholder: "# Persona & Principles\n\nDescribe how this bot thinks, communicates, decides, and what it must never do.",
    starter: "# Soul\n\n## Core Purpose\nDescribe what this bot owns and what great work looks like.\n\n## Voice & Style\n- Be direct, concise, and concrete.\n- Lead with conclusions and risks before details.\n\n## Boundaries\n- Never guess when critical context is missing; ask focused questions.\n- Never fabricate citations, test results, or external state.\n"
  },
  "USER.md": {
    label: "User",
    description: "Bot-specific notes about you (preferences, role, working style), layered on top of ~/.nora/USER.md.",
    placeholder: "# About the User\n\nCommunication preferences, priorities, and recurring context for this bot.",
    starter: "# User Context\n\n- Preferred communication style:\n- Key priorities and recurring projects:\n- Decisions or conventions to respect:\n"
  },
  "MEMORY.md": {
    label: "Memory",
    description: "Curated, structured long-term memory document loaded into every thread (paired with daily logs in memory/).",
    placeholder: "# Long-Term Memory\n\n## Preferences\n- ...\n\n## Decisions\n- ...\n\n## Ongoing Context\n- ...",
    starter: "# Memory\n\n## Preferences\n\n## Key Decisions\n\n## Ongoing Context\n"
  },
  "TOOLS.md": {
    label: "Tools",
    description: "Tool, connector, CLI and environment conventions specific to this bot.",
    placeholder: "# Tool & Environment Notes\n\nWhich connectors, repos, commands or conventions this bot should prefer.",
    starter: "# Tools & Environment\n\n- Preferred tools and connectors:\n- Commands or checks to run before reporting done:\n- Things to avoid:\n"
  },
  "HEARTBEAT.md": {
    label: "Heartbeat",
    description: "Checklist for periodic check-in routines. If nothing needs attention, the bot replies HEARTBEAT_OK quietly.",
    placeholder: "# Heartbeat Checklist\n\n- Check for blocked PRs or failed checks\n- Surface anything urgent; reply HEARTBEAT_OK if all clear.",
    starter: "# Heartbeat Checklist\n\nReview the following on each scheduled check-in:\n- Any urgent blockers, failures, or overdue items requiring the user's attention.\n- Any meaningful changes since the last check-in.\n\nIf nothing needs action or reporting, reply with exactly `HEARTBEAT_OK`.\n"
  },
  "BOOTSTRAP.md": {
    label: "Bootstrap",
    description: "One-time first-chat onboarding guide. The bot uses it to interview you, write SOUL.md/USER.md, then removes it.",
    placeholder: "# First-Chat Onboarding\n\nInstructions for the bot's first conversation with you.",
    starter: "# First-Chat Onboarding\n\nThis is your first conversation with the user. Before taking on regular tasks:\n1. Briefly introduce yourself (your name and role) and ask 3–4 focused questions to calibrate how you should work together: their main goals for you, preferred tone/detail level, key tools or repositories, and any strict boundaries.\n2. Once they answer, use `write_bot_file` to save a crisp, tailored `SOUL.md` and `USER.md` reflecting what you learned.\n3. Delete `BOOTSTRAP.md` using `write_bot_file` with `delete: true` so future conversations skip onboarding.\n4. Confirm what you saved and ask what they'd like to tackle first.\n"
  }
};

export function isSharedBotHomeFile(name: (typeof BOT_HOME_FILES)[number]): boolean {
  return (SHARED_BOT_HOME_FILES as readonly string[]).includes(name);
}

/** Extracts display name and description from a `SKILL.md` file (YAML frontmatter or first heading/paragraph). */
export function parseBotSkillMetadata(skillId: string, content: string): { name: string; description: string } {
  const normalized = content.replace(/\r\n/g, "\n").trim();
  let body = normalized;
  let frontName: string | null = null;
  let frontDescription: string | null = null;
  if (normalized.startsWith("---\n")) {
    const end = normalized.indexOf("\n---", 4);
    if (end > 0) {
      const header = normalized.slice(4, end);
      body = normalized.slice(end + 4).trim();
      for (const line of header.split("\n")) {
        const match = /^([a-zA-Z0-9_-]+):\s*(.*)$/.exec(line.trim());
        if (!match) continue;
        const key = match[1].toLowerCase();
        const value = match[2].trim().replace(/^["']|["']$/g, "");
        if (key === "name" && value) frontName = value;
        if (key === "description" && value) frontDescription = value;
      }
    }
  }
  const heading = /^#\s+(.+)$/m.exec(body)?.[1]?.trim() ?? null;
  const paragraph = body
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .find((block) => block && !block.startsWith("#"))
    ?.replace(/\s+/g, " ") ?? "";
  return {
    name: (frontName || heading || skillId).slice(0, 100),
    description: (frontDescription || paragraph).slice(0, 400)
  };
}
