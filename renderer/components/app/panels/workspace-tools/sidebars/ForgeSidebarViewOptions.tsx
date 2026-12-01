import { SlidersHorizontal } from "lucide-react";
import { availableForgeSidebarGroupings } from "@/components/app/logic/forge-items/sidebarView";
import type { ItemSort } from "@/components/app/types/forge-items/list.types";
import type { ForgeSidebarGrouping, ForgeSidebarViewOptionsProps } from "@/components/app/types/forge-items/sidebarView.types";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select } from "@/components/ui/select";

const SORT_OPTIONS: readonly { id: ItemSort; label: string }[] = [
  { id: "updated", label: "Recently updated" },
  { id: "newest", label: "Newest number" },
  { id: "title", label: "Title (A–Z)" }
];

/** Compact view options popover (Author filter, Group by, Sort by, Reset) matching ThreadViewOptions. */
export function ForgeSidebarViewOptions({
  kind,
  authors,
  author,
  grouping,
  sort,
  hasFilterActive,
  onAuthorChange,
  onGroupingChange,
  onSortChange,
  onReset
}: ForgeSidebarViewOptionsProps) {
  const groupingOptions = availableForgeSidebarGroupings(kind);
  const active = hasFilterActive || author !== null || grouping !== "none" || sort !== "updated";
  const noun = kind === "issue" ? "Issue" : "Request";
  const groupingLabel = groupingOptions.find((entry) => entry.id === grouping)?.label ?? "No grouping";
  const sortLabel = SORT_OPTIONS.find((entry) => entry.id === sort)?.label ?? "Recently updated";
  const summary = [
    author ? `Author: ${author}` : "All authors",
    grouping === "none" ? groupingLabel : `Group by ${groupingLabel.toLocaleLowerCase()}`,
    sortLabel
  ].join(" · ");

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="relative size-7 shrink-0 text-muted-foreground hover:text-foreground"
          aria-label={`${noun} view options`}
          aria-description={summary}
          tooltip={`${noun} view options\n${summary}`}
        >
          <SlidersHorizontal className="size-3.5" aria-hidden="true" />
          {active && <span className="absolute right-1 top-1 size-1.5 rounded-full bg-primary" aria-hidden="true" />}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64 p-3" aria-label={`${noun} view options`}>
        <h3 className="mb-3 text-xs font-medium">View options</h3>
        <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-3">
          <span className="text-xs text-muted-foreground">Author</span>
          <Select
            value={author ?? ""}
            aria-label={`Filter ${noun.toLocaleLowerCase()}s by author`}
            className="h-8 px-2 text-xs"
            onChange={(event) => onAuthorChange(event.target.value || null)}
          >
            <option value="">All authors</option>
            {authors.map((entry) => (
              <option key={entry.author} value={entry.author}>
                {entry.author} ({entry.count})
              </option>
            ))}
          </Select>

          <span className="text-xs text-muted-foreground">Group by</span>
          <Select
            value={grouping}
            aria-label={`Group ${noun.toLocaleLowerCase()}s by`}
            className="h-8 px-2 text-xs"
            onChange={(event) => {
              const entry = groupingOptions.find((candidate) => candidate.id === event.target.value);
              if (entry) onGroupingChange(entry.id satisfies ForgeSidebarGrouping);
            }}
          >
            {groupingOptions.map((entry) => (
              <option key={entry.id} value={entry.id}>{entry.label}</option>
            ))}
          </Select>

          <span className="text-xs text-muted-foreground">Sort by</span>
          <Select
            value={sort}
            aria-label={`Sort ${noun.toLocaleLowerCase()}s by`}
            className="h-8 px-2 text-xs"
            onChange={(event) => {
              const entry = SORT_OPTIONS.find((candidate) => candidate.id === event.target.value);
              if (entry) onSortChange(entry.id);
            }}
          >
            {SORT_OPTIONS.map((entry) => (
              <option key={entry.id} value={entry.id}>{entry.label}</option>
            ))}
          </Select>
        </div>

        <div className="mt-3 border-t border-border/60 pt-2">
          <Button
            type="button"
            variant="ghost"
            className="h-7 w-full justify-start px-1 text-xs text-muted-foreground"
            disabled={!active}
            onClick={onReset}
          >
            Reset view
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
