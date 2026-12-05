import { createHash } from "node:crypto";
import type { BotHomeContextBundle, BotHomeStore } from "@main/types/bots/home.types";

const SOUL_BUDGET = 12_000;
const USER_BUDGET = 4_000;
const MEMORY_MD_BUDGET = 6_000;
const TOOLS_BUDGET = 4_000;
const BOOTSTRAP_BUDGET = 4_000;
const DAILY_LOG_BUDGET = 3_000;

function clip(text: string, max: number): string {
  const trimmed = text.trim();
  return trimmed.length > max ? `${trimmed.slice(0, max).trimEnd()}\n…(truncated; read full file with read_bot_file)` : trimmed;
}

/**
 * Assembles a bot's file-backed workspace context (`SOUL.md`, global+bot `USER.md`, `MEMORY.md`,
 * `TOOLS.md`, `BOOTSTRAP.md`, recent `memory/YYYY-MM-DD.md` daily logs, and progressive-disclosure `skills/` index).
 */
export async function buildBotHomeContext(
  store: BotHomeStore,
  botId: string,
  sharedWorkspacePath: string | null,
  snapshotInstructions: string
): Promise<BotHomeContextBundle | null> {
  const [snapshot, recentLogs] = await Promise.all([
    store.snapshot(botId, sharedWorkspacePath),
    store.recentDailyLogs(botId, 2)
  ]);

  const sections = new Map<string, string>();
  const blocks: string[] = [];
  const fileByName = new Map(snapshot.files.map((entry) => [entry.name, entry]));

  // Include SOUL.md whenever it exists and differs from the thread's frozen instructions (so edits take effect live).
  const soul = fileByName.get("SOUL.md");
  const soulText = soul?.exists ? soul.content.trim() : "";
  if (soulText && soulText !== snapshotInstructions.trim()) {
    const rendered = `Live SOUL.md (your current persona and operating principles; supersedes older frozen instructions):\n${clip(soulText, SOUL_BUDGET)}`;
    sections.set("SOUL.md", rendered);
    blocks.push(rendered);
  }

  // Layer global ~/.nora/USER.md with bot-specific USER.md so every bot understands who it works for.
  const globalUser = snapshot.globalUserContent.trim();
  const botUser = fileByName.get("USER.md")?.exists ? (fileByName.get("USER.md")?.content.trim() ?? "") : "";
  if (globalUser || botUser) {
    const parts: string[] = [];
    if (globalUser) parts.push(`Global user profile (~/.nora/USER.md):\n${clip(globalUser, USER_BUDGET)}`);
    if (botUser) parts.push(`Bot-specific user notes (USER.md):\n${clip(botUser, USER_BUDGET)}`);
    const rendered = parts.join("\n\n");
    sections.set("USER.md", rendered);
    blocks.push(rendered);
  }

  const tools = fileByName.get("TOOLS.md");
  if (tools?.exists && tools.content.trim()) {
    const rendered = `Tool & environment conventions (TOOLS.md):\n${clip(tools.content, TOOLS_BUDGET)}`;
    sections.set("TOOLS.md", rendered);
    blocks.push(rendered);
  }

  const memoryMd = fileByName.get("MEMORY.md");
  if (memoryMd?.exists && memoryMd.content.trim()) {
    const rendered = `Curated long-term memory (MEMORY.md; update with write_bot_file):\n${clip(memoryMd.content, MEMORY_MD_BUDGET)}`;
    sections.set("MEMORY.md", rendered);
    blocks.push(rendered);
  }

  if (recentLogs.length) {
    const combined = recentLogs
      .map((entry) => `### ${entry.date}\n${entry.content}`)
      .join("\n\n");
    const rendered = `Recent episodic daily log (memory/YYYY-MM-DD.md; append with append_daily_log):\n${clip(combined, DAILY_LOG_BUDGET)}`;
    sections.set("daily-logs", rendered);
    blocks.push(rendered);
  }

  if (snapshot.skills.length) {
    const lines = snapshot.skills.map((skill) =>
      `- ${skill.id} (${skill.name})${skill.description ? `: ${skill.description}` : ""}`
    );
    const rendered = `Your installed bot skills (call read_bot_skill with the skill id before using a skill):\n${lines.join("\n")}`;
    sections.set("skills", rendered);
    blocks.push(rendered);
  }

  if (snapshot.knowledge.length) {
    const lines = snapshot.knowledge.map((doc) =>
      `- ${doc.fileName} (${doc.mimeKind}, ${doc.extractedChars.toLocaleString()} chars)${doc.preview ? `: ${doc.preview.slice(0, 140)}` : ""}`
    );
    const rendered = `Your attached knowledge files (read on demand with read_bot_knowledge or search with recall):\n${lines.join("\n")}`;
    sections.set("knowledge", rendered);
    blocks.push(rendered);
  }

  const bootstrap = fileByName.get("BOOTSTRAP.md");
  if (bootstrap?.exists && bootstrap.content.trim()) {
    const rendered = `ACTIVE ONBOARDING (BOOTSTRAP.md — follow this until onboarding is complete, then delete BOOTSTRAP.md with write_bot_file):\n${clip(bootstrap.content, BOOTSTRAP_BUDGET)}`;
    sections.set("BOOTSTRAP.md", rendered);
    blocks.push(rendered);
  }

  if (!blocks.length) return null;
  const guidance = blocks.join("\n\n");
  const fingerprint = createHash("sha256").update(guidance).digest("hex").slice(0, 16);
  return { fingerprint, sections, guidance };
}
