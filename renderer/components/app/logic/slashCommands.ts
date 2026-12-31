import { isAcpProviderKind } from "@shared/providers/providerKinds";
import type { SlashCommandEntry, SlashCommandKind } from "@shared/types/conversation/slashCommands.types";
import type { ProviderKind } from "@shared/types/provider/providerKind.types";
import type { ComposerTokenRange } from "@/components/app/types/composerInput.types";
import type { SlashCommandCounts, SlashCommandFilterKind, SlashCommandGroup } from "@/components/app/types/composerSlashCommands.types";
import type { MenuFilter } from "@/components/app/types/menuFilter.types";

const FILTERS: readonly { id: SlashCommandFilterKind; label: string }[] = [
  { id: "all", label: "All" }, { id: "command", label: "Commands" }, { id: "skill", label: "Skills" }, { id: "agent", label: "Agents" }
];

const SLASH_QUERY_MAX = 64;

const KIND_ORDER: readonly SlashCommandKind[] = ["command", "skill", "agent"];

const KIND_RANK: Readonly<Record<SlashCommandKind, number>> = {
  command: 0,
  skill: 1,
  agent: 2
};

export const SLASH_COMMAND_GROUP_LABELS: Readonly<Record<SlashCommandKind, string>> = {
  command: "Commands",
  skill: "Skills",
  agent: "Agents"
};

/** Returns true when the active provider supports composer slash-command discovery. */
export function supportsSlashCommands(providerKind: ProviderKind): boolean {
  return providerKind === "claude" || isAcpProviderKind(providerKind);
}

/**
 * Matches a leading `/query` token at the start of the composer up to the caret.
 * Disallows whitespace, newlines, and inner slashes so file paths (e.g. `/Users/name/...`) do not open the menu.
 */
export function activeSlashCommandToken(text: string, caret: number): ComposerTokenRange | null {
  if (caret <= 0 || text[0] !== "/") return null;
  const query = text.slice(1, caret);
  if (query.length > SLASH_QUERY_MAX) return null;
  if (/[\s\r\n/]/.test(query)) return null;
  return { start: 0, query };
}

function matchRank(entry: SlashCommandEntry, wanted: string): number {
  const name = entry.name.toLocaleLowerCase();
  const aliases = (entry.aliases ?? []).map((alias) => alias.toLocaleLowerCase());
  const description = entry.description.toLocaleLowerCase();
  const terms = wanted.split(/\s+/).filter(Boolean);
  if (terms.length > 1) {
    const haystack = `${name} ${aliases.join(" ")} ${description}`;
    if (!terms.every((term) => haystack.includes(term))) return -1;
    if (terms.every((term) => name.includes(term))) return 4;
    return 6;
  }
  if (name === wanted) return 0;
  if (aliases.some((alias) => alias === wanted)) return 1;
  if (name.startsWith(wanted)) return 2;
  if (aliases.some((alias) => alias.startsWith(wanted))) return 3;
  if (name.includes(wanted)) return 4;
  if (aliases.some((alias) => alias.includes(wanted))) return 5;
  if (description.includes(wanted)) return 6;
  return -1;
}

/** Filters and ranks slash commands & agents against the user's query and optional kind filter. */
export function filterSlashCommands(
  entries: readonly SlashCommandEntry[],
  query: string,
  kindFilter: SlashCommandFilterKind = "all"
): SlashCommandEntry[] {
  const scoped = kindFilter === "all" ? entries : entries.filter((entry) => entry.kind === kindFilter);
  const wanted = query.trim().replace(/^\/+/, "").toLocaleLowerCase();
  if (!wanted) {
    return [...scoped].sort((left, right) => {
      const byKind = KIND_RANK[left.kind] - KIND_RANK[right.kind];
      return byKind !== 0 ? byKind : left.name.localeCompare(right.name);
    });
  }
  const scored: { entry: SlashCommandEntry; rank: number }[] = [];
  for (const entry of scoped) {
    const rank = matchRank(entry, wanted);
    if (rank >= 0) scored.push({ entry, rank });
  }
  scored.sort((left, right) => {
    if (left.rank !== right.rank) return left.rank - right.rank;
    const byKind = KIND_RANK[left.entry.kind] - KIND_RANK[right.entry.kind];
    return byKind !== 0 ? byKind : left.entry.name.localeCompare(right.entry.name);
  });
  return scored.map((item) => item.entry);
}

/** Counts matching entries per category for the current query (ignoring the active kind filter). */
export function countSlashCommandsByKind(entries: readonly SlashCommandEntry[], query: string): SlashCommandCounts {
  const matched = filterSlashCommands(entries, query, "all");
  const counts = { all: matched.length, command: 0, skill: 0, agent: 0 };
  for (const entry of matched) counts[entry.kind]++;
  return counts;
}

/** The categories with matches, plus the chosen one so it stays on screen when typing empties it. */
export function slashCommandFilters(counts: SlashCommandCounts, selected: SlashCommandFilterKind): MenuFilter<SlashCommandFilterKind>[] {
  return FILTERS.filter(({ id }) => id === "all" || counts[id] > 0 || id === selected).map((filter) => ({ ...filter, count: counts[filter.id] }));
}

/**
 * Groups filtered slash commands into Commands, Skills, and Agents with contiguous `startIndex` offsets
 * so keyboard navigation matches visual order top-to-bottom.
 */
export function groupSlashCommands(entries: readonly SlashCommandEntry[]): {
  groups: SlashCommandGroup[];
  flat: SlashCommandEntry[];
} {
  const byKind: Record<SlashCommandKind, SlashCommandEntry[]> = { command: [], skill: [], agent: [] };
  for (const entry of entries) byKind[entry.kind].push(entry);
  const groups: SlashCommandGroup[] = [];
  const flat: SlashCommandEntry[] = [];
  for (const kind of KIND_ORDER) {
    const list = byKind[kind];
    if (!list.length) continue;
    groups.push({ kind, label: SLASH_COMMAND_GROUP_LABELS[kind], entries: list, startIndex: flat.length });
    flat.push(...list);
  }
  return { groups, flat };
}

/**
 * Formats the text inserted when a user picks an entry (without trailing space; `insertComposerToken` appends one).
 * Commands and skills insert `/<name>`, while subagents insert natural invocation syntax understood by Claude SDK prompts.
 */
export function formatSlashCommandInsertion(entry: SlashCommandEntry): string {
  if (entry.kind === "agent") return `Use the ${entry.name} agent to`;
  return `/${entry.name}`;
}
