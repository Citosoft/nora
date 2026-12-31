import type { ComposerSuggestionOption, MentionFilterId, MentionKind } from "@/components/app/types/composerInput.types";
import type { MenuFilter } from "@/components/app/types/menuFilter.types";

const KINDS: readonly { id: MentionKind; label: string }[] = [
  { id: "bot", label: "Bots" }, { id: "member", label: "People" }, { id: "device", label: "Devices" }, { id: "model", label: "Models" }
];

export function mentionKind(option: ComposerSuggestionOption): MentionKind { return option.kind ?? "bot"; }

export function mentionKindLabel(kind: MentionKind): string { return KINDS.find((entry) => entry.id === kind)?.label ?? ""; }

/** One filter per kind on offer, counting what matches the query. Kinds stay while typing so the row does not jump; a single kind needs no filters. */
export function mentionFilters(offered: readonly ComposerSuggestionOption[], matched: readonly ComposerSuggestionOption[]): MenuFilter<MentionFilterId>[] {
  const count = (kind: MentionKind): number => matched.filter((option) => mentionKind(option) === kind).length;
  const kinds = KINDS.filter(({ id }) => offered.some((option) => mentionKind(option) === id));
  return kinds.length < 2 ? [] : [{ id: "all", label: "All", count: matched.length }, ...kinds.map(({ id, label }) => ({ id, label, count: count(id) }))];
}

export function filterMentions(matched: readonly ComposerSuggestionOption[], filter: MentionFilterId): ComposerSuggestionOption[] {
  return matched.filter((option) => filter === "all" || mentionKind(option) === filter);
}
