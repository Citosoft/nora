import { Bot, Search, Sparkles, Terminal, X } from "lucide-react";
import { menuItemClass, menuSurfaceClass } from "@/components/ui/menu-styles";
import { cn } from "@/lib/utils";
import type { ComposerSlashMenuProps, SlashCommandFilterKind } from "@/components/app/types/composerSlashCommands.types";
import type { SlashCommandKind } from "@shared/types/conversation/slashCommands.types";

const FILTER_TABS: readonly { kind: SlashCommandFilterKind; label: string }[] = [
  { kind: "all", label: "All" },
  { kind: "command", label: "Commands" },
  { kind: "skill", label: "Skills" },
  { kind: "agent", label: "Agents" }
];

function SlashCommandIcon({ kind }: { kind: SlashCommandKind }) {
  if (kind === "agent") return <Bot className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />;
  if (kind === "skill") return <Sparkles className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />;
  return <Terminal className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />;
}

/**
 * Grouped, filterable, keyboard-navigable popover list for composer `/` slash commands, skills, and agents.
 * Typing `/foo` filters from the composer directly, or users can filter by category / search inside the menu.
 */
export function ComposerSlashMenu({
  id,
  groups,
  counts,
  activeIndex,
  kindFilter,
  searchQuery,
  loading,
  message,
  onRetry,
  onKindFilterChange,
  onSearchQueryChange,
  onSearchKeyDown,
  onPick,
  onHover
}: ComposerSlashMenuProps) {
  const hasEntries = groups.length > 0;
  const visibleTabs = FILTER_TABS.filter((tab) => tab.kind === "all" || counts[tab.kind] > 0 || kindFilter === tab.kind);
  const showControls = !loading && (counts.all > 0 || searchQuery.length > 0 || kindFilter !== "all");

  return (
    <div
      className={cn(
        "absolute bottom-full left-0 z-20 mb-2 flex max-h-80 w-[min(34rem,100%)] flex-col overflow-hidden p-0",
        menuSurfaceClass
      )}
    >
      {showControls && (
        <div className="shrink-0 space-y-1.5 border-b border-border/60 p-2">
          <div className="relative flex items-center">
            <Search className="pointer-events-none absolute left-2 size-3.5 text-muted-foreground" aria-hidden="true" />
            <input
              type="text"
              value={searchQuery}
              onChange={(event) => onSearchQueryChange(event.target.value)}
              onKeyDown={onSearchKeyDown}
              placeholder="Filter commands, skills, agents…"
              aria-label="Filter slash commands"
              className="h-7 w-full rounded-md border border-border/60 bg-background/70 pl-7 pr-7 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear filter"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => onSearchQueryChange("")}
                className="absolute right-1.5 rounded p-0.5 text-muted-foreground hover:text-foreground"
              >
                <X className="size-3" aria-hidden="true" />
              </button>
            )}
          </div>
          {visibleTabs.length > 2 && (
            <div role="tablist" aria-label="Filter by category" className="flex flex-wrap items-center gap-1">
              {visibleTabs.map((tab) => {
                const selected = kindFilter === tab.kind;
                return (
                  <button
                    key={tab.kind}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => onKindFilterChange(tab.kind)}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors",
                      selected
                        ? "bg-accent text-accent-foreground"
                        : "text-muted-foreground hover:bg-accent/50 hover:text-foreground"
                    )}
                  >
                    <span>{tab.label}</span>
                    <span className="text-[10px] opacity-70">{counts[tab.kind]}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      <div id={id} role="listbox" aria-label="Slash commands" className="overflow-y-auto p-1">
        {!hasEntries && (
          <div role="presentation" className="px-2 py-2.5 text-[12px] text-muted-foreground">
            <span role={loading ? "status" : undefined}>{message || "No matching commands"}</span>
            {onRetry && (
              <button
                type="button"
                className="ml-2 rounded underline focus-visible:ring-2 focus-visible:ring-ring"
                onMouseDown={(event) => event.preventDefault()}
                onClick={onRetry}
              >
                Retry
              </button>
            )}
          </div>
        )}

        {groups.map((group) => (
          <div key={group.kind} role="group" aria-label={group.label} className="mb-1 last:mb-0">
            <div className="sticky top-0 z-10 flex items-center justify-between bg-popover/95 px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground backdrop-blur-sm">
              <span>{group.label}</span>
              <span className="font-normal opacity-70">{group.entries.length}</span>
            </div>
            <ul className="space-y-0.5">
              {group.entries.map((entry, offset) => {
                const index = group.startIndex + offset;
                const active = index === activeIndex;
                return (
                  <li
                    key={`${entry.kind}:${entry.name}`}
                    id={`${id}-${index}`}
                    role="option"
                    aria-selected={active}
                    onMouseDown={(event) => event.preventDefault()}
                    onMouseEnter={() => onHover(index)}
                    onClick={() => onPick(entry)}
                    ref={(element) => { if (active) element?.scrollIntoView({ block: "nearest" }); }}
                    className={cn(
                      menuItemClass,
                      "items-baseline gap-2 hover:bg-transparent",
                      active && "bg-accent/70 hover:bg-accent/70 [&>svg]:text-popover-foreground"
                    )}
                  >
                    <span className="self-center"><SlashCommandIcon kind={entry.kind} /></span>
                    <span className="shrink-0 font-mono text-[13px]">
                      {entry.kind === "agent" ? entry.name : `/${entry.name}`}
                    </span>
                    {entry.argumentHint && (
                      <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                        {entry.argumentHint}
                      </span>
                    )}
                    {entry.description && (
                      <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground" title={entry.description}>
                        {entry.description}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}
