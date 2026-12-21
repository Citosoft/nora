import { Search } from "lucide-react";
import { createPortal } from "react-dom";
import { HomeBotAvatar } from "@/components/app/shared/HomeBotAvatar";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import type { useQuickSearch } from "@/components/app/hooks/useQuickSearch";
import type { QuickSearchLabels } from "@/components/app/types/quick-search/quickSearch.types";

interface QuickSearchPaletteProps<TPick> {
  search: ReturnType<typeof useQuickSearch<TPick>>;
  labels: QuickSearchLabels;
  resolvedTheme: "light" | "dark";
}

/** The palette overlay: a query box over grouped results, driven entirely by `useQuickSearch`. */
export function QuickSearchPalette<TPick>({ search, labels, resolvedTheme }: QuickSearchPaletteProps<TPick>) {
  const { open, query, setQuery, highlightedIndex, setHighlightedIndex, sections, resultCount, inputRef, scrollRef, onKeyDown, select, setOpen } = search;
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[20000] flex items-start justify-center bg-background/80 px-4 pb-10 pt-[min(12rem,15vh)] backdrop-blur-sm" role="presentation"
      onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
      <div role="dialog" aria-modal="true" aria-label={labels.dialog}
        className="flex max-h-[min(560px,calc(100vh-6rem))] w-[min(640px,calc(100vw-2rem))] flex-col overflow-hidden rounded-lg border border-border/80 bg-popover text-popover-foreground shadow-2xl"
        onMouseDown={(event) => event.stopPropagation()}>
        <div className="flex shrink-0 items-center gap-2 border-b border-border/60 px-3 py-2.5">
          <Search className={cn("size-4 shrink-0", resolvedTheme === "light" ? "text-slate-500" : "text-muted-foreground")} aria-hidden />
          <Input ref={inputRef} value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={onKeyDown} placeholder={labels.placeholder}
            aria-label={`${labels.dialog} query`} autoComplete="off" spellCheck={false}
            className="h-9 flex-1 border-0 bg-transparent px-0 text-sm shadow-none focus-visible:ring-0 focus-visible:ring-offset-0" />
          <kbd className="hidden shrink-0 rounded border border-border/70 bg-muted/50 px-1.5 py-0.5 font-mono text-[9px] text-muted-foreground sm:inline-block">Esc</kbd>
        </div>
        <div role="listbox" aria-label={`${labels.dialog} results`} className="min-h-0 flex-1" onKeyDown={onKeyDown} tabIndex={-1}>
          {!resultCount ? <div className="px-4 py-10 text-center text-sm text-muted-foreground">{query.trim() ? labels.noMatches : labels.nothingYet}</div> : (
            <ScrollArea ref={scrollRef} className="max-h-[min(420px,calc(100vh-14rem))]">
              <div className="space-y-2 p-2">
                {sections.map(({ group, entries }) => {
                  const Icon = group.icon;
                  return <div key={group.id} className="space-y-1">
                    <div className="flex items-center gap-1.5 px-2 pt-1 text-xs font-medium text-muted-foreground">
                      <Icon className="size-3.5 shrink-0 opacity-80" aria-hidden />{group.label}
                    </div>
                    <div className="space-y-0.5">
                      {entries.map(({ row, flatIndex }) => {
                        const active = flatIndex === highlightedIndex;
                        return <button key={row.key} type="button" role="option" aria-selected={active} data-quick-search-index={flatIndex}
                          className={cn("flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition", active ? "bg-accent text-accent-foreground" : "hover:bg-accent/50")}
                          onMouseEnter={() => setHighlightedIndex(flatIndex)} onClick={() => select(row)}>
                          {row.bot && <HomeBotAvatar bot={row.bot} size={20} />}
                          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                            <span className="truncate font-medium">{row.title}</span>
                            {row.subtitle && <span className={cn("truncate text-xs", active ? "opacity-90" : "text-muted-foreground")}>{row.subtitle}</span>}
                          </span>
                        </button>;
                      })}
                    </div>
                  </div>;
                })}
              </div>
            </ScrollArea>
          )}
        </div>
        <div className="shrink-0 border-t border-border/60 px-3 py-2 text-[10px] text-muted-foreground">
          <span className="hidden sm:inline">↑↓ to navigate · Enter to open · </span>Esc to close
        </div>
      </div>
    </div>,
    document.body
  );
}
