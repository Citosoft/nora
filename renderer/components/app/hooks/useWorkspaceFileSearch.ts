import { useEffect, useState } from "react";
import { noraWorkspaceClient } from "@/components/app/clients/noraWorkspaceClient";
import { useCanonicalAppSnapshot } from "@/components/app/hooks/useAppDomainState";
import type { WorkspaceFileSearch } from "@/components/app/types/workspaceFiles.types";
import type { WorkspaceSearchResult } from "@shared/appTypes";

const SEARCH_DEBOUNCE_MS = 180;

/** Debounced content search across the active workspace's files, run only while `enabled`. */
export function useWorkspaceFileSearch(enabled: boolean): WorkspaceFileSearch {
  const snapshot = useCanonicalAppSnapshot();
  const projectId = snapshot?.project?.id ?? null;
  const changesRoot = snapshot?.changesRoot ?? null;
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<WorkspaceSearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isCaseSensitive, setIsCaseSensitive] = useState(false);

  useEffect(() => {
    if (!enabled) {
      setIsSearching(false);
      return;
    }
    const trimmedQuery = query.trim();
    if (!trimmedQuery || !projectId) {
      setResults([]);
      setIsSearching(false);
      return;
    }
    let cancelled = false;
    const timeoutId = window.setTimeout(() => {
      setIsSearching(true);
      void noraWorkspaceClient.searchWorkspaceFiles({
        projectId,
        query: trimmedQuery,
        rootPath: changesRoot || undefined,
        caseSensitive: isCaseSensitive
      }).then((next) => {
        if (!cancelled) {
          setResults(next);
          setIsSearching(false);
        }
      }).catch(() => {
        if (!cancelled) {
          setResults([]);
          setIsSearching(false);
        }
      });
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
    };
  }, [changesRoot, enabled, isCaseSensitive, projectId, query]);

  return { query, results, isSearching, isCaseSensitive, setQuery, setIsCaseSensitive };
}
