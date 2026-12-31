import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { activeSlashCommandToken, countSlashCommandsByKind, filterSlashCommands, groupSlashCommands, slashCommandFilters } from "@/components/app/logic/slashCommands";
import type { ComposerSlashCommandsInput, ComposerSlashCommandsState } from "@/components/app/types/composerSlashCommands.types";
import type { SlashCommandEntry } from "@shared/types/conversation/slashCommands.types";
import { useThreadRead } from "./useThreadRead";

const NO_FILTERS: ComposerSlashCommandsState["filters"] = [];

export function useComposerSlashCommands({
  value,
  caret,
  disabled,
  source,
  searchQuery = "",
  kindFilter = "all"
}: ComposerSlashCommandsInput): ComposerSlashCommandsState {
  const [revision, setRevision] = useState(0);
  const retry = useCallback(() => setRevision((current) => current + 1), []);
  const token = !disabled && source ? activeSlashCommandToken(value, caret) : null;

  const targetIdentity = source
    ? `${source.providerKind}:${source.instanceId ?? "local"}:${source.workspacePath}:${source.nativeConversationId ?? ""}`
    : "";
  const activeIdentity = token && source ? targetIdentity : "";

  const state = useThreadRead(
    activeIdentity && source ? async () => ({ identity: targetIdentity, entries: await source.read() }) : null,
    activeIdentity,
    String(revision),
    "Slash commands could not be loaded."
  );

  // Retain the last loaded list for the current target so re-opening `/` does not flash a loading state.
  const cached = useRef<{ identity: string; entries: readonly SlashCommandEntry[] } | null>(null);
  useEffect(() => {
    if (state.status === "ready" && state.value.identity === targetIdentity) {
      cached.current = state.value;
    }
  }, [state, targetIdentity]);

  const rawEntries = useMemo(() => {
    if (state.status === "ready" && state.value.identity === targetIdentity) return state.value.entries;
    if (cached.current && cached.current.identity === targetIdentity) return cached.current.entries;
    return null;
  }, [state, targetIdentity]);

  if (!token) {
    return { token: null, entries: [], groups: [], filters: NO_FILTERS, loading: false };
  }

  if (rawEntries !== null) {
    const effectiveQuery = searchQuery.trim() ? searchQuery : token.query;
    const filters = slashCommandFilters(countSlashCommandsByKind(rawEntries, effectiveQuery), kindFilter);
    const filtered = filterSlashCommands(rawEntries, effectiveQuery, kindFilter);
    const { groups, flat } = groupSlashCommands(filtered);
    const message = rawEntries.length
      ? "No matching commands."
      : "No slash commands available for this runtime.";
    return { token, entries: flat, groups, filters, loading: false, message };
  }

  if (state.status === "failed") {
    return { token, entries: [], groups: [], filters: NO_FILTERS, loading: false, message: state.message, retry };
  }

  return { token, entries: [], groups: [], filters: NO_FILTERS, loading: true, message: "Loading commands…" };
}
