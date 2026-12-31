import { isCompletedComposerMention } from "@/components/app/logic/composerContent";
import { createElement, useCallback, useEffect, useState } from "react";
import { activeComposerToken, matchMentions } from "@/components/app/logic/composerTokens";
import { formatIssueReference, issueReference } from "@/components/app/logic/forge-items/issueReference";
import { matchWorkspaceIssues } from "@/components/app/logic/forge-items/issueSuggestions";
import { ForgeProviderIcon } from "@/components/app/views/ForgeProviderIcon";
import { useThreadRead } from "./useThreadRead";
import { useTagSuggestions } from "./useTagSuggestions";
import { filterMentions, mentionFilters } from "@/components/app/logic/mentionFilters";
import type { MenuFilter } from "@/components/app/types/menuFilter.types";
import type { ComposerSuggestionOption, ComposerSuggestionsInput, MentionFilterId } from "@/components/app/types/composerInput.types";

const NO_MENTIONS: readonly ComposerSuggestionOption[] = [];

function mentionLabel(mentions: readonly ComposerSuggestionOption[], tags: boolean): string {
  const kinds = [...(mentions.some((entry) => entry.kind !== "member") ? ["a bot"] : []), ...(mentions.some((entry) => entry.kind === "member") ? ["a teammate"] : []), ...(tags ? ["a device", "a model"] : [])];
  return `Mention ${new Intl.ListFormat("en-GB", { type: "disjunction" }).format(kinds)}`;
}

export function useComposerSuggestions({ value, pastes, caret, disabled, mentions: people, tagSource, issueSource }: ComposerSuggestionsInput) {
  const [revision, setRevision] = useState(0);
  const retry = useCallback(() => setRevision((current) => current + 1), []);
  const issue = !disabled && issueSource ? activeComposerToken(value, caret, "#", pastes) : null;
  const botCandidate = !disabled && (people?.length || tagSource) ? activeComposerToken(value, caret, "@", pastes) : null;
  const mentions = people ?? NO_MENTIONS;
  const bot = botCandidate && !isCompletedComposerMention(value, caret, botCandidate.start, mentions, pastes) ? botCandidate : null;
  const token = issue && (!bot || issue.start > bot.start) ? issue : bot;
  const projectId = token?.trigger === "#" ? issueSource?.projectId : null;
  const identity = projectId ?? "";
  const state = useThreadRead(projectId && issueSource ? async () => ({ projectId, items: await issueSource.read() }) : null,
    identity, String(revision), "Workspace issues could not be loaded.");
  const tags = useTagSuggestions(tagSource, token?.trigger === "@");
  // A filter belongs to one "@", so the next one starts from everything again.
  const [picked, setPicked] = useState<{ start: number; filter: MentionFilterId } | null>(null);
  const start = token?.trigger === "@" ? token.start : null;
  useEffect(() => { if (start === null) setPicked(null); }, [start]);
  const setFilter = useCallback((next: MentionFilterId) => { if (start !== null) setPicked({ start, filter: next }); }, [start]);
  const wanted = picked && picked.start === start ? picked.filter : "all";
  let filters: MenuFilter<MentionFilterId>[] = [];
  let filter: MentionFilterId = "all";
  let options: ComposerSuggestionOption[] = [];
  let message: string | undefined;
  let loading = false;
  if (token?.trigger === "#") {
    if (state.status === "ready" && state.value.projectId === projectId) {
      options = matchWorkspaceIssues(state.value.items, token.query).map((item) => {
        const reference = issueReference(item);
        return { id: item.id, name: `#${item.number}`, detail: item.title, insertText: formatIssueReference(reference),
          icon: createElement(ForgeProviderIcon, { provider: reference.provider, className: "size-3.5 shrink-0" }) };
      });
      message = state.value.items.length ? "No matching issues. Try a number or title." : "No open issues in this workspace.";
    } else if (state.status === "failed") message = state.message;
    else { loading = true; message = "Loading workspace issues…"; }
  } else if (token) {
    const offered = [...mentions, ...tags.options];
    const matched = matchMentions(offered, token.query);
    filters = mentionFilters(offered, matched);
    if (filters.some(({ id }) => id === wanted)) filter = wanted;
    options = filterMentions(matched, filter);
    if (tags.loading && (filter === "all" || filter === "model")) message = "Loading models…";
  }
  return { token, options, filters, filter, setFilter, grouped: filters.length > 0 && filter === "all" && !token?.query, message, loading, retry: state.status === "failed" ? retry : undefined,
    label: token?.trigger === "#" ? "Open workspace issues" : mentionLabel(mentions, !!tagSource) };
}
