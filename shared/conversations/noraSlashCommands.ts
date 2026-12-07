import type { SlashCommandEntry } from "@shared/types/conversation/slashCommands.types";
import type { NoraSlashCommandMatch } from "@shared/types/conversation/sideChat.types";
import { parseSideChatCommand } from "./sideChat";

/**
 * Claude Code built-in (`builtin: true`) commands that are prompt-driven and actually execute in headless SDK mode.
 * Interactive terminal TUI dialogs (/mcp, /hooks, /config, /chrome, /usage, /vim, /theme, /permissions, /agents, etc.)
 * are excluded so the `/` menu only lists commands that work inside Nora.
 */
const CLAUDE_HEADLESS_BUILTIN_COMMANDS: ReadonlySet<string> = new Set([
  "init",
  "review",
  "pr-comments",
  "security-review",
  "simplify",
  "batch",
  "debug",
  "insights"
]);

/**
 * CLI/TUI-only commands for non-Claude providers (e.g. ACP) that cannot work inside Nora's desktop UI.
 */
const TUI_ONLY_SLASH_COMMANDS: ReadonlySet<string> = new Set([
  "theme",
  "vim",
  "terminal-setup",
  "statusline",
  "login",
  "logout",
  "exit",
  "quit",
  "resume",
  "ide",
  "color",
  "keybindings"
]);

export const NORA_BUILTIN_SLASH_COMMANDS: readonly SlashCommandEntry[] = [
  {
    name: "btw",
    aliases: ["side"],
    description: "Open an ephemeral side chat without interrupting this thread",
    kind: "command",
    source: "nora",
    argumentHint: "<question>"
  },
  {
    name: "compact",
    description: "Compact this thread's conversation context",
    kind: "command",
    source: "nora"
  },
  {
    name: "new",
    aliases: ["clear"],
    description: "Start a fresh thread in this workspace",
    kind: "command",
    source: "nora"
  },
  {
    name: "model",
    description: "Switch provider, account profile, or model",
    kind: "command",
    source: "nora"
  }
];

export function isTuiOnlySlashCommand(name: string): boolean {
  return TUI_ONLY_SLASH_COMMANDS.has(name.trim().replace(/^\/+/, "").toLowerCase());
}

/**
 * Merges Nora's built-in slash commands with provider-supplied commands, keeping all skills and agents,
 * restricting Claude built-ins to prompt-driven headless-safe commands, removing TUI-only ACP entries,
 * and deduplicating any provider command handled natively by Nora.
 */
export function mergeNoraSlashCommands(
  providerEntries: readonly SlashCommandEntry[],
  options: { canCompact: boolean }
): SlashCommandEntry[] {
  const builtins = NORA_BUILTIN_SLASH_COMMANDS.filter((entry) => entry.name !== "compact" || options.canCompact);
  const ownedNames = new Set<string>();
  for (const entry of NORA_BUILTIN_SLASH_COMMANDS) {
    ownedNames.add(entry.name.toLowerCase());
    for (const alias of entry.aliases ?? []) ownedNames.add(alias.toLowerCase());
  }
  const filteredProvider = providerEntries.filter((entry) => {
    const normalized = entry.name.trim().replace(/^\/+/, "").toLowerCase();
    if (!normalized) return false;
    if (ownedNames.has(normalized)) return false;
    // User/project/plugin skills and subagents always execute cleanly as prompts/agents.
    if (entry.kind === "skill" || entry.kind === "agent") return true;
    // Claude Code exposes ~50 TUI-only built-in dialogs; only keep prompt-driven built-ins that work headlessly.
    if (entry.source === "claude") return CLAUDE_HEADLESS_BUILTIN_COMMANDS.has(normalized);
    return !isTuiOnlySlashCommand(normalized);
  });
  return [...builtins, ...filteredProvider];
}

/** Recognizes built-in Nora slash commands so they execute natively instead of being sent as literal prompt text. */
export function parseNoraSlashCommand(text: string): NoraSlashCommandMatch {
  const side = parseSideChatCommand(text);
  if (side.matched) return { kind: "side-chat", prompt: side.prompt };
  const trimmed = text.trim();
  if (/^\/compact$/i.test(trimmed)) return { kind: "compact" };
  if (/^\/(?:new|clear)$/i.test(trimmed)) return { kind: "new-thread" };
  if (/^\/model$/i.test(trimmed)) return { kind: "model-picker" };
  return { kind: "none" };
}
