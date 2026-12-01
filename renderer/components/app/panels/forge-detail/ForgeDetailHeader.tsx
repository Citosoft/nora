import { ArrowLeft, ArrowUpRight, RefreshCcw } from "lucide-react";
import type { ForgeDetailHeaderProps } from "@/components/app/types/forge-items/detail.types";
import { Button } from "@/components/ui/button";

/** Slim v2 chrome header bar shared by Issue and Pull/Merge Request detail views. */
export function ForgeDetailHeader({
  backLabel,
  repoLabel,
  provider,
  webUrl,
  loading,
  disabled = false,
  onBack,
  onRefresh,
  onOpenUrl,
  actions
}: ForgeDetailHeaderProps) {
  const providerName = provider === "gitlab" ? "GitLab" : "GitHub";
  return (
    <header className="workspace-shell-surface workspace-chrome-surface flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border/60 px-4 py-2 sm:px-6">
      <div className="flex min-w-0 items-center gap-2">
        <Button type="button" variant="ghost" size="sm" className="h-8 gap-1.5 px-2 text-muted-foreground hover:text-foreground" onClick={onBack}>
          <ArrowLeft className="size-4" aria-hidden="true" />
          <span>{backLabel}</span>
        </Button>
        <span className="text-border" aria-hidden="true">/</span>
        <span className="truncate text-xs text-muted-foreground">{repoLabel}</span>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {actions}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-8 text-muted-foreground hover:text-foreground"
          aria-label="Refresh"
          tooltip="Refresh"
          disabled={loading || disabled}
          onClick={onRefresh}
        >
          <RefreshCcw className={`size-3.5 ${loading ? "motion-safe:animate-spin" : ""}`} aria-hidden="true" />
        </Button>
        {webUrl && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 gap-1 text-xs"
            onClick={() => onOpenUrl(webUrl)}
          >
            <span>Open in {providerName}</span>
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </Button>
        )}
      </div>
    </header>
  );
}
