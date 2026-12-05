import type { AgentInfo, SlashCommand } from "@anthropic-ai/claude-agent-sdk";
import type { ClaudeRuntimeOptions } from "@main/types/execution/claude.types";
import type { ClaudeSlashCommandsOptions } from "@main/types/execution/slashCommands.types";
import type { SlashCommandEntry } from "@shared/types/conversation/slashCommands.types";
import { withClaudeControlSession } from "./controlSession";

const DEFAULT_COMMANDS_TTL_MS = 5 * 60_000;

function cleanName(raw: string): string {
  return raw.trim().replace(/^\/+/, "");
}

function cleanAliases(aliases: readonly string[] | undefined, primaryName: string): string[] | undefined {
  if (!aliases?.length) return undefined;
  const primaryLower = primaryName.toLocaleLowerCase();
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const alias of aliases) {
    const next = cleanName(alias);
    const key = next.toLocaleLowerCase();
    if (!next || key === primaryLower || seen.has(key)) continue;
    seen.add(key);
    cleaned.push(next);
  }
  return cleaned.length ? cleaned : undefined;
}

/**
 * Normalizes Claude `supportedCommands()` and `supportedAgents()` into a single list of slash-menu entries.
 * When two command rows share a name, a `builtin` row takes precedence (matching Claude Code's resolution rule).
 */
export function normalizeClaudeSlashCommands(
  commands: readonly SlashCommand[],
  agents: readonly AgentInfo[]
): SlashCommandEntry[] {
  const byCommandName = new Map<string, { entry: SlashCommandEntry; builtin: boolean }>();
  for (const command of commands) {
    const name = cleanName(command.name);
    if (!name) continue;
    const key = name.toLocaleLowerCase();
    const builtin = Boolean(command.builtin);
    const existing = byCommandName.get(key);
    if (existing && (existing.builtin || !builtin)) continue;
    const argumentHint = command.argumentHint?.trim() || null;
    const aliases = cleanAliases(command.aliases, name);
    byCommandName.set(key, {
      builtin,
      entry: {
        name,
        description: command.description?.trim() ?? "",
        argumentHint,
        ...(aliases ? { aliases } : {}),
        kind: builtin ? "command" : "skill",
        source: "claude"
      }
    });
  }

  const byAgentName = new Map<string, SlashCommandEntry>();
  for (const agent of agents) {
    const name = cleanName(agent.name);
    if (!name) continue;
    const key = name.toLocaleLowerCase();
    if (byAgentName.has(key)) continue;
    byAgentName.set(key, {
      name,
      description: agent.description?.trim() ?? "",
      argumentHint: null,
      kind: "agent",
      source: "claude"
    });
  }

  return [
    ...[...byCommandName.values()].map((item) => item.entry),
    ...byAgentName.values()
  ];
}

/**
 * Queries Claude's `supportedCommands()` and `supportedAgents()` through the shared control session,
 * caching results per workspace with a TTL and deduplicating concurrent in-flight reads.
 */
export function createClaudeSlashCommands(
  runtime: ClaudeRuntimeOptions,
  options: ClaudeSlashCommandsOptions = {}
): (cwd: string) => Promise<SlashCommandEntry[]> {
  const ttlMs = options.ttlMs ?? DEFAULT_COMMANDS_TTL_MS;
  const now = options.now ?? (() => Date.now());
  const read = options.read ?? ((cwd: string) => withClaudeControlSession(runtime, cwd, async (session) => {
    const [commands, agents] = await Promise.all([
      session.supportedCommands(),
      session.supportedAgents()
    ]);
    return { commands, agents };
  }));

  const cache = new Map<string, { at: number; result: Promise<SlashCommandEntry[]> }>();

  return (cwd: string): Promise<SlashCommandEntry[]> => {
    const cached = cache.get(cwd);
    if (cached && now() - cached.at < ttlMs) return cached.result;
    const result = read(cwd).then(({ commands, agents }) => normalizeClaudeSlashCommands(commands, agents));
    const entry = { at: now(), result };
    cache.set(cwd, entry);
    void result.catch(() => {
      if (cache.get(cwd) === entry) cache.delete(cwd);
    });
    return result;
  };
}
