import { useEffect, useState } from "react";
import type { SearchFiles, WorkspaceFileSearch } from "@/components/app/types/workspaceFiles.types";
import type { WorkspaceSearchResult } from "@shared/appTypes";

const SEARCH_DEBOUNCE_MS = 180;

/** Debounced content search across a workspace's files, run only while there is something to search with; `search` must be memoized. */
export function useFileSearch(search: SearchFiles | null): WorkspaceFileSearch {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<WorkspaceSearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isCaseSensitive, setIsCaseSensitive] = useState(false);

  useEffect(() => {
    if (!search) {
      setIsSearching(false);
      return;
    }
    const trimmedQuery = query.trim();
    if (!trimmedQuery) {
      setResults([]);
      setIsSearching(false);
      return;
    }
    let cancelled = false;
    const timeoutId = window.setTimeout(() => {
      setIsSearching(true);
      void search(trimmedQuery, isCaseSensitive).then((next) => {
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
  }, [isCaseSensitive, query, search]);

  return { query, results, isSearching, isCaseSensitive, setQuery, setIsCaseSensitive };
}
