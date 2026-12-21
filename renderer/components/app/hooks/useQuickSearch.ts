import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { groupQuickSearchRows, quickSearchResults } from "@/components/app/logic/quick-search/results";
import type { QuickSearchOptions, QuickSearchRow } from "@/components/app/types/quick-search/quickSearch.types";

const NO_ROWS: readonly never[] = [];

/** State and keyboard handling for a quick search palette: open requests, the query, the highlighted row and what picking does. */
export function useQuickSearch<TPick>({ groups, buildRows, leadingRows, openRequestId, onPick }: QuickSearchOptions<TPick>) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const lastOpenRequestRef = useRef(0);
  const highlightSyncRef = useRef({ open: false, query: "", resultCount: 0 });

  const rows = useMemo(() => open ? buildRows() : NO_ROWS, [open, buildRows]);
  const displayRows = useMemo<readonly QuickSearchRow<TPick>[]>(
    () => open ? [...(leadingRows?.(query) ?? []), ...quickSearchResults(groups, rows, query)] : NO_ROWS,
    [open, leadingRows, query, groups, rows]
  );
  const sections = useMemo(() => groupQuickSearchRows(groups, displayRows), [groups, displayRows]);

  const close = (): void => { setOpen(false); setQuery(""); };

  useEffect(() => {
    if (openRequestId === 0 || openRequestId === lastOpenRequestRef.current) return;
    lastOpenRequestRef.current = openRequestId;
    setOpen(true);
    setQuery("");
    setHighlightedIndex(0);
    queueMicrotask(() => { inputRef.current?.focus(); inputRef.current?.select(); });
  }, [openRequestId]);

  useLayoutEffect(() => { if (open) inputRef.current?.focus(); }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: globalThis.KeyboardEvent): void => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      close();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [open]);

  const resultCount = displayRows.length;
  useEffect(() => {
    if (!open) { highlightSyncRef.current = { open: false, query: "", resultCount: 0 }; return; }
    const previous = highlightSyncRef.current;
    highlightSyncRef.current = { open: true, query, resultCount };
    if (!previous.open || previous.query !== query) { setHighlightedIndex(resultCount ? 0 : -1); return; }
    if (previous.resultCount !== resultCount) {
      setHighlightedIndex((current) => resultCount === 0 ? -1 : current >= resultCount ? resultCount - 1 : current);
    }
  }, [open, query, resultCount]);

  useLayoutEffect(() => {
    if (!open || highlightedIndex < 0) return;
    scrollRef.current?.querySelector<HTMLElement>(`[data-quick-search-index="${highlightedIndex}"]`)?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [highlightedIndex, open, resultCount]);

  const select = (row: QuickSearchRow<TPick>): void => { onPick(row.pick); close(); };
  const moveHighlight = (direction: 1 | -1): void => {
    if (!resultCount) return;
    setHighlightedIndex((current) => direction === 1 ? ((current < 0 ? 0 : current) + 1) % resultCount : current <= 0 ? resultCount - 1 : current - 1);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLElement>): void => {
    if (event.key === "ArrowDown") { event.preventDefault(); moveHighlight(1); }
    else if (event.key === "ArrowUp") { event.preventDefault(); moveHighlight(-1); }
    else if (event.key === "Enter" && highlightedIndex >= 0 && highlightedIndex < resultCount) { event.preventDefault(); select(displayRows[highlightedIndex]); }
  };

  return {
    open, query, setQuery, highlightedIndex, setHighlightedIndex, sections, resultCount, inputRef, scrollRef, onKeyDown, select,
    setOpen: (next: boolean): void => { if (next) setOpen(true); else close(); }
  };
}
