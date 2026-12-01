import { Check, Copy, Search } from "lucide-react";
import { useCopyToClipboard } from "@/components/app/hooks/useCopyToClipboard";
import type { WorkflowRunLogToolbarProps } from "@/components/app/types/forge-items/workflowRun.types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** Search and copy controls for the selected job's log. */
export function WorkflowRunLogToolbar({ query, matchCount, copyText, onQueryChange }: WorkflowRunLogToolbarProps) {
  const { copied, copy } = useCopyToClipboard();
  return (
    <div className="flex items-center gap-1.5">
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input
          type="search"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape" && query) {
              event.stopPropagation();
              onQueryChange("");
            }
          }}
          placeholder="Search log"
          aria-label="Search this job's log"
          className="h-8 w-44 pl-8 pr-14 text-xs sm:w-56"
        />
        {matchCount !== null && (
          <span aria-live="polite" className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] tabular-nums text-muted-foreground">
            {matchCount}
          </span>
        )}
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-8 text-muted-foreground hover:text-foreground"
        aria-label={copied ? "Log copied" : "Copy log"}
        tooltip={copied ? "Copied" : "Copy log"}
        disabled={!copyText}
        onClick={() => copyText && copy(copyText)}
      >
        {copied ? <Check className="size-3.5" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
      </Button>
    </div>
  );
}
