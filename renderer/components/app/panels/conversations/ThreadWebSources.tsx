import { useState } from "react";
import { ExternalLink, Globe } from "lucide-react";
import { noraSystemClient } from "@/components/app/clients/noraSystemClient";
import type { ThreadWebSourcesProps } from "@/components/app/types/threadWebSources.types";
import { Button } from "@/components/ui/button";

const COLLAPSED_LIMIT = 6;

/** Web pages returned or opened by web search tools in this thread, newest first. */
export function ThreadWebSources({ sources, partial }: ThreadWebSourcesProps) {
  const [showAll, setShowAll] = useState(false);
  const visible = showAll ? sources : sources.slice(0, COLLAPSED_LIMIT);
  const hiddenCount = sources.length - visible.length;
  return <div className="space-y-2 border-t border-border/50 pt-3">
    <p className="flex items-center gap-1.5 font-medium"><Globe className="size-3.5" aria-hidden="true" />Web sources
      <span className="font-normal tabular-nums text-muted-foreground">{sources.length}</span></p>
    <ul className="space-y-0.5" aria-label="Thread web sources">{visible.map((source) => <li key={source.url}>
      <button type="button" className="group flex w-full min-w-0 items-center gap-2 rounded-md px-1.5 py-1 text-left hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        title={source.url} aria-label={`Open ${source.title ?? source.host}`} onClick={() => void noraSystemClient.openExternalUrl(source.url)}>
        <Globe className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="block truncate">{source.title ?? source.host}</span>
          <span className="block truncate text-[9px] text-muted-foreground">{source.title ? source.host : source.displayUrl}</span>
        </span>
        <ExternalLink className="size-3 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" aria-hidden="true" />
      </button>
    </li>)}</ul>
    {sources.length > COLLAPSED_LIMIT && <Button variant="ghost" size="sm" className="h-6 px-1.5 text-[10px] text-muted-foreground"
      onClick={() => setShowAll((current) => !current)}>
      {showAll ? "Show fewer" : `Show ${hiddenCount} more`}
    </Button>}
    {partial && <p className="text-[9px] text-muted-foreground">Earlier messages may hold more sources.</p>}
  </div>;
}
