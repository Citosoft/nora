import { folderBreadcrumbs } from "@/components/app/logic/folderPaths";
import type { RemoteFolderBrowserProps } from "@/components/app/types/folderBrowser.types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  ArrowUp,
  Check,
  ChevronRight,
  Eye,
  EyeOff,
  Folder,
  GitBranch,
  Home,
  LoaderCircle,
  RefreshCw,
  Search,
} from "lucide-react";
import { useMemo } from "react";

export function RemoteFolderBrowser({ browser, label, onSelect }: RemoteFolderBrowserProps) {
  const { listing, loading, error, showHidden, setShowHidden, filter, setFilter, browse, reload } = browser;
  const currentPath = listing?.currentPath ?? "";
  const parentPath = listing?.parentPath ?? null;

  const breadcrumbs = useMemo(
    () => (currentPath ? folderBreadcrumbs(currentPath) : []),
    [currentPath],
  );

  const visibleEntries = useMemo(() => {
    const entries = listing?.entries ?? [];
    const normalizedFilter = filter.trim().toLowerCase();
    return entries.filter((entry) => {
      if (!showHidden && entry.isHidden) {
        return false;
      }
      if (normalizedFilter && !entry.name.toLowerCase().includes(normalizedFilter)) {
        return false;
      }
      return true;
    });
  }, [listing?.entries, showHidden, filter]);

  const hiddenCount = useMemo(
    () => (listing?.entries ?? []).filter((entry) => entry.isHidden).length,
    [listing?.entries],
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
          <span className="truncate font-mono text-[11px] text-foreground">
            {label}
          </span>
          {listing?.isGitRepository ? (
            <Badge variant="outline" className="h-5 gap-1 px-1.5 text-[10px] font-normal">
              <GitBranch className="size-3" aria-hidden="true" />
              Git repo
            </Badge>
          ) : null}
        </div>
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 gap-1 px-2 text-xs"
            disabled={loading || !parentPath}
            onClick={() => {
              if (parentPath) {
                void browse(parentPath);
              }
            }}
            aria-label="Parent folder"
          >
            <ArrowUp className="size-3.5" />
            Up
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 gap-1 px-2 text-xs"
            disabled={loading}
            onClick={() => void browse("~")}
            aria-label="Home folder"
          >
            <Home className="size-3.5" />
            Home
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-7"
            disabled={loading}
            onClick={() => void reload()}
            aria-label="Refresh remote folder"
          >
            <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
          </Button>
        </div>
      </div>

      {breadcrumbs.length > 0 ? (
        <nav
          aria-label="Remote folder path"
          className="flex items-center gap-0.5 overflow-x-auto rounded-md border border-border bg-muted/30 px-2 py-1.5 font-mono text-[11px]"
        >
          {breadcrumbs.map((segment, index) => {
            const isLast = index === breadcrumbs.length - 1;
            return (
              <div key={segment.path} className="flex shrink-0 items-center gap-0.5">
                {index > 0 ? (
                  <ChevronRight className="size-3 text-muted-foreground" aria-hidden="true" />
                ) : null}
                <button
                  type="button"
                  disabled={loading || isLast}
                  onClick={() => void browse(segment.path)}
                  className={
                    isLast
                      ? "rounded px-1.5 py-0.5 font-medium text-foreground"
                      : "rounded px-1.5 py-0.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  }
                >
                  {segment.label}
                </button>
              </div>
            );
          })}
        </nav>
      ) : null}

      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="text"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            placeholder="Filter folders in this directory…"
            disabled={loading || !listing}
            className="h-8 pl-8 text-xs"
            aria-label="Filter remote folders"
          />
        </div>
        <Button
          type="button"
          variant={showHidden ? "secondary" : "ghost"}
          size="sm"
          className="h-8 shrink-0 gap-1.5 px-2.5 text-xs"
          disabled={loading || !listing}
          onClick={() => setShowHidden(!showHidden)}
          aria-pressed={showHidden}
        >
          {showHidden ? (
            <Eye className="size-3.5" aria-hidden="true" />
          ) : (
            <EyeOff className="size-3.5" aria-hidden="true" />
          )}
          Hidden{hiddenCount > 0 ? ` (${hiddenCount})` : ""}
        </Button>
      </div>

      {error ? (
        <div
          role="alert"
          className="space-y-2 rounded-md bg-destructive/10 px-3 py-2.5 text-xs leading-5 text-destructive"
        >
          <p>{error}</p>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 text-xs text-foreground"
              disabled={loading}
              onClick={() => void browse("~")}
            >
              <Home className="size-3.5" />
              Open home directory
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 text-xs text-foreground"
              disabled={loading}
              onClick={() => void reload()}
            >
              Retry
            </Button>
          </div>
        </div>
      ) : null}

      <div className="flex min-h-[240px] flex-1 flex-col overflow-hidden rounded-md border border-border bg-muted/20">
        {loading ? (
          <div
            role="status"
            className="flex flex-1 items-center justify-center gap-2 px-4 py-10 text-xs text-muted-foreground"
          >
            <LoaderCircle className="size-4 animate-spin" />
            Reading remote folders…
          </div>
        ) : visibleEntries.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-1 px-4 py-10 text-center text-xs text-muted-foreground">
            <p>
              {listing
                ? filter.trim()
                  ? `No folders match “${filter.trim()}”.`
                  : "No subfolders in this directory."
                : "No directory loaded."}
            </p>
            {listing && !showHidden && hiddenCount > 0 && !filter.trim() ? (
              <button
                type="button"
                onClick={() => setShowHidden(true)}
                className="text-xs text-foreground underline underline-offset-4 hover:opacity-80"
              >
                Show {hiddenCount} hidden {hiddenCount === 1 ? "folder" : "folders"}
              </button>
            ) : null}
          </div>
        ) : (
          <ul
            aria-label="Remote folders"
            className="min-h-0 flex-1 divide-y divide-border/60 overflow-y-auto"
          >
            {visibleEntries.map((entry) => (
              <li
                key={entry.path}
                className="group flex items-center gap-2 px-2 py-1 transition-colors hover:bg-muted/60"
              >
                <button
                  type="button"
                  onClick={() => void browse(entry.path)}
                  className="flex min-w-0 flex-1 items-center gap-2.5 rounded px-1.5 py-1.5 text-left text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Folder
                    className="size-4 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <span className="truncate font-medium text-foreground">
                    {entry.name}
                  </span>
                  {entry.isGitRepository ? (
                    <Badge
                      variant="outline"
                      className="h-4 shrink-0 gap-1 px-1.5 text-[10px] font-normal text-muted-foreground"
                    >
                      <GitBranch className="size-2.5" aria-hidden="true" />
                      Git
                    </Badge>
                  ) : null}
                  <ChevronRight
                    className="ml-auto size-3.5 shrink-0 text-muted-foreground/60 transition-colors group-hover:text-foreground"
                    aria-hidden="true"
                  />
                </button>
                {onSelect ? <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 shrink-0 gap-1 px-2 text-[11px] opacity-80 hover:opacity-100"
                  onClick={() => onSelect(entry.path)}
                >
                  <Check className="size-3" />
                  Select
                </Button> : null}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
