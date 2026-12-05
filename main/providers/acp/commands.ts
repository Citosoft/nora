import type { AcpAvailableCommand } from "@main/types/execution/acp.types";
import type { SlashCommandEntry } from "@shared/types/conversation/slashCommands.types";

/** Normalizes ACP `available_commands_update` entries into Nora's shared slash-command shape. */
export function normalizeAcpSlashCommands(commands: readonly AcpAvailableCommand[]): SlashCommandEntry[] {
  const seen = new Set<string>();
  const normalized: SlashCommandEntry[] = [];
  for (const command of commands) {
    const name = command.name.trim().replace(/^\/+/, "");
    if (!name) continue;
    const key = name.toLocaleLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    normalized.push({
      name,
      description: command.description.trim(),
      argumentHint: command.inputHint?.trim() || null,
      kind: "command",
      source: "acp"
    });
  }
  return normalized;
}
