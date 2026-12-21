import type { CommandBarContext, CommandBarState, CommandBarSuggestion } from "@/components/app/types/work-home/workHome.types";

export const COMMAND_BAR_SUGGESTION_LIMIT = 6;
const EMPTY: CommandBarState = { suggestions: [], intent: null };

/** The text a picked bot leaves in the bar, ready for the message to follow. */
export function botMention(name: string): string {
  return `@${name} `;
}

function readBotMention(rest: string, context: CommandBarContext): CommandBarState {
  const lower = rest.toLowerCase();
  // A finished mention: "@Name message". The longest matching name wins, so "Sales Bot" is not read as "Sales".
  const named = [...context.bots].sort((a, b) => b.name.length - a.name.length)
    .find((bot) => lower.startsWith(`${bot.name.toLowerCase()} `));
  if (named) return { suggestions: [], intent: { kind: "bot", botId: named.id, text: rest.slice(named.name.length + 1).trim() } };
  const suggestions = context.bots.filter((bot) => bot.name.toLowerCase().startsWith(lower)).slice(0, COMMAND_BAR_SUGGESTION_LIMIT)
    .map<CommandBarSuggestion>((bot) => ({ kind: "bot", id: bot.id, label: bot.name, bot }));
  return { suggestions, intent: null };
}

function readAutomation(rest: string, context: CommandBarContext): CommandBarState {
  const lower = rest.trim().toLowerCase();
  const matches = context.definitions.filter((definition) => definition.name.toLowerCase().includes(lower));
  const suggestions = matches.slice(0, COMMAND_BAR_SUGGESTION_LIMIT).map<CommandBarSuggestion>((definition) => ({ kind: "automation", id: definition.id, label: definition.name }));
  const exact = matches.find((definition) => definition.name.toLowerCase() === lower);
  return { suggestions, intent: exact ? { kind: "automation", definitionId: exact.id } : null };
}

/**
 * Reads the command bar: plain text asks Nora, `@Bot message` asks a bot, and `/name` picks an automation to run.
 * Text that is only a `@` or `/` token being typed yields suggestions and no intent, so Enter never sends half a command.
 */
export function readCommandBar(input: string, context: CommandBarContext): CommandBarState {
  const text = input.trimStart();
  if (text.startsWith("@")) return readBotMention(text.slice(1), context);
  if (text.startsWith("/")) return readAutomation(text.slice(1), context);
  const trimmed = text.trim();
  return trimmed ? { suggestions: [], intent: { kind: "ask", text: trimmed } } : EMPTY;
}
