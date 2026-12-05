import { lstat, readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { isNodeError } from "@main/nodeErrors";
import {
  BOT_SKILL_CONTENT_MAX_CHARS,
  BOT_SKILLS_MAX,
  botSkillIdSchema,
  parseBotSkillMetadata
} from "@shared/bots/home";
import type { BotSkillSummary } from "@shared/types/bots/home.types";
import { BOT_SKILLS_SUBDIR, ensureRealSubdir, readOptionalRegularFile, writeFileAtomic } from "./paths";

const SKILL_ENTRY_FILE = "SKILL.md";
const SKILL_MAX_BYTES = BOT_SKILL_CONTENT_MAX_CHARS * 2;

async function readSkillsInDir(baseDir: string, location: "local" | "shared"): Promise<BotSkillSummary[]> {
  let skillsDir: string | null;
  try {
    skillsDir = await ensureRealSubdir(baseDir, [BOT_SKILLS_SUBDIR], false);
  } catch {
    return [];
  }
  if (!skillsDir) return [];
  let entries;
  try {
    entries = await readdir(skillsDir, { withFileTypes: true });
  } catch (error) {
    if (isNodeError(error) && (error.code === "ENOENT" || error.code === "ENOTDIR")) return [];
    throw error;
  }
  const results: BotSkillSummary[] = [];
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    if (!entry.isDirectory() || entry.isSymbolicLink()) continue;
    const parsedId = botSkillIdSchema.safeParse(entry.name);
    if (!parsedId.success) continue;
    const skillPath = join(skillsDir, parsedId.data);
    try {
      const stat = await lstat(skillPath);
      if (!stat.isDirectory() || stat.isSymbolicLink()) continue;
      const file = await readOptionalRegularFile(join(skillPath, SKILL_ENTRY_FILE), SKILL_MAX_BYTES);
      if (!file) continue;
      const content = file.content.slice(0, BOT_SKILL_CONTENT_MAX_CHARS).trim();
      if (!content) continue;
      const meta = parseBotSkillMetadata(parsedId.data, content);
      results.push({ id: parsedId.data, name: meta.name, description: meta.description, content, location, updatedAt: file.updatedAt });
      if (results.length >= BOT_SKILLS_MAX) break;
    } catch {
      continue;
    }
  }
  return results;
}

/** Lists skills from shared (if any) and local bot homes; local overrides shared on the same skill id. */
export async function listBotHomeSkills(localDir: string, sharedDir: string | null): Promise<BotSkillSummary[]> {
  const byId = new Map<string, BotSkillSummary>();
  if (sharedDir) {
    for (const skill of await readSkillsInDir(sharedDir, "shared")) byId.set(skill.id, skill);
  }
  for (const skill of await readSkillsInDir(localDir, "local")) byId.set(skill.id, skill);
  return [...byId.values()].sort((a, b) => a.id.localeCompare(b.id)).slice(0, BOT_SKILLS_MAX);
}

export async function saveBotHomeSkill(targetDir: string, skillId: string, content: string, location: "local" | "shared"): Promise<BotSkillSummary> {
  const id = botSkillIdSchema.parse(skillId);
  const trimmed = content.trim().slice(0, BOT_SKILL_CONTENT_MAX_CHARS);
  if (!trimmed) throw new Error("Skill content cannot be empty.");
  const skillDir = await ensureRealSubdir(targetDir, [BOT_SKILLS_SUBDIR, id], true);
  if (!skillDir) throw new Error("Could not create bot skill directory.");
  const filePath = join(skillDir, SKILL_ENTRY_FILE);
  await writeFileAtomic(filePath, `${trimmed}\n`);
  const meta = parseBotSkillMetadata(id, trimmed);
  return { id, name: meta.name, description: meta.description, content: trimmed, location, updatedAt: new Date().toISOString() };
}

export async function deleteBotHomeSkill(targetDir: string, skillId: string): Promise<boolean> {
  const id = botSkillIdSchema.parse(skillId);
  const skillsDir = await ensureRealSubdir(targetDir, [BOT_SKILLS_SUBDIR], false).catch(() => null);
  if (!skillsDir) return false;
  const skillPath = join(skillsDir, id);
  try {
    const stat = await lstat(skillPath);
    if (!stat.isDirectory() || stat.isSymbolicLink()) return false;
    await rm(skillPath, { recursive: true, force: true });
    return true;
  } catch (error) {
    if (isNodeError(error) && error.code === "ENOENT") return false;
    throw error;
  }
}
