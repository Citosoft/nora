import { useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronRight, CircleDot, GitPullRequest, LoaderCircle, RefreshCcw, Settings } from "lucide-react";
import { useAppMainCenterContent } from "@/components/app/context/appMainCenterContentContext";
import { useSessionCenterPorts } from "@/components/app/hooks/useSessionCenterPorts";
import { useThreadTime } from "@/components/app/hooks/useThreadTime";
import { useWorkspaceNavigation } from "@/components/app/hooks/useWorkspaceNavigation";
import { isDraftRequest } from "@/components/app/logic/forge-items/list";
import {
  collectForgeSidebarAuthors,
  filterAndSortForgeSidebarItems,
  groupForgeSidebarItems,
  isIssueRecent,
  isIssueStale
} from "@/components/app/logic/forge-items/sidebarView";
import type { ItemSort } from "@/components/app/types/forge-items/list.types";
import type { ForgeSidebarFilter, ForgeSidebarGrouping } from "@/components/app/types/forge-items/sidebarView.types";
import type { ForgeItemsSidebarProps } from "@/components/app/types/toolSidebars.types";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ForgeSidebarViewOptions } from "./ForgeSidebarViewOptions";

/** Pull/Merge requests and Issues mode in the main sidebar with quick filters, author/sort/group options, and collapsible groups. */
export function ForgeItemsSidebar({ workspace, kind, query, collapsed }: ForgeItemsSidebarProps) {
  const { forgeItems } = useSessionCenterPorts();
  const { workspaceSessionPanelProps } = useAppMainCenterContent();
  const { openTool } = useWorkspaceNavigation();
  const nowMs = useThreadTime();
  const [filter, setFilter] = useState<ForgeSidebarFilter>("all");
  const [author, setAuthor] = useState<string | null>(null);
  const [grouping, setGrouping] = useState<ForgeSidebarGrouping>("none");
  const [sort, setSort] = useState<ItemSort>("updated");
  const [collapsedGroups, setCollapsedGroups] = useState<ReadonlySet<string>>(() => new Set());

  useEffect(() => {
    setFilter("all");
    setAuthor(null);
    setGrouping("none");
    setSort("updated");
    setCollapsedGroups(new Set());
  }, [kind, workspace.project.id]);

  const isIssues = kind === "issue";
  const current = workspace.project.id === forgeItems.projectId;
  const overview = current ? forgeItems.overview : null;
  const loading = !current || forgeItems.loading || !overview;
  const provider = overview?.repo?.provider ?? "gitlab";
  const rawItems = (isIssues ? overview?.issues : overview?.pullRequests) ?? [];

  const authors = useMemo(() => collectForgeSidebarAuthors(rawItems), [rawItems]);
  const effectiveAuthor = author && authors.some((entry) => entry.author === author) ? author : null;

  const items = useMemo(
    () =>
      filterAndSortForgeSidebarItems(
        rawItems,
        kind,
        query,
        { filter, author: effectiveAuthor, grouping, sort },
        nowMs
      ),
    [rawItems, kind, query, filter, effectiveAuthor, grouping, sort, nowMs]
  );

  const groups = useMemo(
    () => groupForgeSidebarItems(items, kind, grouping, nowMs),
    [items, kind, grouping, nowMs]
  );

  if (collapsed) return <div className="min-h-0 flex-1" />;

  const draftCount = isIssues ? 0 : rawItems.filter(isDraftRequest).length;
  const readyCount = rawItems.length - draftCount;
  const recentIssueCount = isIssues ? rawItems.filter((item) => isIssueRecent(item, nowMs)).length : 0;
  const staleIssueCount = isIssues ? rawItems.filter((item) => isIssueStale(item, nowMs)).length : 0;

  const Icon = isIssues ? CircleDot : GitPullRequest;
  const noun = isIssues ? "issues" : provider === "github" ? "pull requests" : "merge requests";
  const numberPrefix = !isIssues && provider === "gitlab" ? "!" : "#";
  const activeForgeTab = workspaceSessionPanelProps.forgeViewerTab;
  const error = overview?.errorMessage;
  const reconnectProvider = overview?.reconnectProvider ?? null;
  const hasFilters = Boolean(query.trim() || filter !== "all" || effectiveAuthor !== null);

  const toggleGroup = (groupId: string): void => {
    setCollapsedGroups((currentSet) => {
      const next = new Set(currentSet);
      if (!next.delete(groupId)) next.add(groupId);
      return next;
    });
  };

  const resetView = (): void => {
    setFilter("all");
    setAuthor(null);
    setGrouping("none");
    setSort("updated");
    setCollapsedGroups(new Set());
  };

  return (
    <section aria-label={isIssues ? "Workspace issues" : "Workspace requests"} className="flex min-h-0 w-full flex-1 flex-col">
      {overview?.repo && (
        <div className="shrink-0 space-y-2 px-3 pb-2">
          <div className="flex items-center gap-1">
            <h2 className="min-w-0 flex-1 truncate pl-1 text-[10px] font-medium text-muted-foreground">
              {isIssues ? "Open issues" : provider === "github" ? "Pull requests" : "Merge requests"} · {items.length}
            </h2>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-7 shrink-0 text-muted-foreground hover:text-foreground"
              aria-label={`Refresh ${noun}`}
              tooltip="Refresh"
              disabled={loading}
              onClick={forgeItems.refresh}
            >
              <RefreshCcw className={`size-3.5 ${loading ? "motion-safe:animate-spin" : ""}`} aria-hidden="true" />
            </Button>
            <ForgeSidebarViewOptions
              kind={kind}
              authors={authors}
              author={effectiveAuthor}
              grouping={grouping}
              sort={sort}
              hasFilterActive={filter !== "all"}
              onAuthorChange={setAuthor}
              onGroupingChange={(nextGrouping) => {
                setGrouping(nextGrouping);
                setCollapsedGroups(new Set());
              }}
              onSortChange={setSort}
              onReset={resetView}
            />
          </div>

          {isIssues ? (
            <Tabs
              value={filter === "recent" || filter === "stale" ? filter : "all"}
              onValueChange={(value) => {
                if (value === "all" || value === "recent" || value === "stale") setFilter(value);
              }}
            >
              <TabsList className="w-full">
                <TabsTrigger value="all" className="flex-1 justify-center px-2">
                  All
                  {rawItems.length > 0 && <span className="text-[11px] tabular-nums opacity-70">{rawItems.length}</span>}
                </TabsTrigger>
                <TabsTrigger value="recent" className="flex-1 justify-center px-2">
                  Active
                  {recentIssueCount > 0 && <span className="text-[11px] tabular-nums opacity-70">{recentIssueCount}</span>}
                </TabsTrigger>
                <TabsTrigger value="stale" className="flex-1 justify-center px-2">
                  Triage
                  {staleIssueCount > 0 && <span className="text-[11px] tabular-nums opacity-70">{staleIssueCount}</span>}
                </TabsTrigger>
              </TabsList>
            </Tabs>
          ) : (
            <Tabs
              value={filter === "ready" || filter === "draft" ? filter : "all"}
              onValueChange={(value) => {
                if (value === "all" || value === "ready" || value === "draft") setFilter(value);
              }}
            >
              <TabsList className="w-full">
                <TabsTrigger value="all" className="flex-1 justify-center px-2">
                  All
                  {rawItems.length > 0 && <span className="text-[11px] tabular-nums opacity-70">{rawItems.length}</span>}
                </TabsTrigger>
                <TabsTrigger value="ready" className="flex-1 justify-center px-2">
                  Ready
                  {readyCount > 0 && <span className="text-[11px] tabular-nums opacity-70">{readyCount}</span>}
                </TabsTrigger>
                <TabsTrigger value="draft" className="flex-1 justify-center px-2">
                  Draft
                  {draftCount > 0 && <span className="text-[11px] tabular-nums opacity-70">{draftCount}</span>}
                </TabsTrigger>
              </TabsList>
            </Tabs>
          )}
        </div>
      )}

      <nav aria-label={noun} className="min-h-0 flex-1 overflow-y-auto px-3 pb-2">
        {loading ? (
          <p role="status" className="flex items-center gap-2 px-2 py-3 text-xs text-muted-foreground">
            <LoaderCircle className="size-3.5 motion-safe:animate-spin" aria-hidden="true" />
            Loading {noun}…
          </p>
        ) : error ? (
          <div className="space-y-2 px-2 py-2">
            <p role="alert" className="text-xs text-destructive">{error}</p>
            <div className="flex flex-wrap gap-1.5">
              <Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={forgeItems.refresh}>Try again</Button>
              {reconnectProvider && (
                <Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={() => forgeItems.reconnect(reconnectProvider)}>Reconnect</Button>
              )}
            </div>
          </div>
        ) : !overview?.repo ? (
          <div className="space-y-2 px-2 py-2">
            <p className="text-xs text-muted-foreground">Connect a GitHub or GitLab account to browse {noun} here.</p>
            <Button type="button" variant="outline" size="sm" className="h-7 gap-1.5 text-xs" onClick={forgeItems.openIntegrations}>
              <Settings className="size-3" aria-hidden="true" />
              Integrations
            </Button>
          </div>
        ) : groups.length > 0 ? (
          <div className="space-y-2">
            {groups.map((group) => {
              const isCollapsed = Boolean(group.label && collapsedGroups.has(group.id));
              return (
                <div key={group.id} role={group.label ? "group" : undefined} aria-label={group.label ?? undefined}>
                  {group.label && (
                    <button
                      type="button"
                      aria-expanded={!isCollapsed}
                      onClick={() => toggleGroup(group.id)}
                      className="flex w-full items-center gap-1.5 rounded-md px-1.5 py-1 text-left text-[10px] font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {isCollapsed ? (
                        <ChevronRight className="size-3 shrink-0" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="size-3 shrink-0" aria-hidden="true" />
                      )}
                      <span className="min-w-0 flex-1 truncate">{group.label}</span>
                      <span className="text-[9px] tabular-nums">{group.items.length}</span>
                    </button>
                  )}
                  {!isCollapsed && (
                    <ul className="space-y-0.5">
                      {group.items.map((item) => {
                        const active = activeForgeTab?.projectId === workspace.project.id
                          && activeForgeTab.kind === kind
                          && activeForgeTab.number === item.number;
                        const draft = !isIssues && isDraftRequest(item);
                        return (
                          <li key={item.id}>
                            <button
                              type="button"
                              aria-current={active ? "page" : undefined}
                              onClick={() => {
                                forgeItems.open(workspace.project.id, kind, item);
                                openTool(workspace.project.id, isIssues ? "issues" : "merge-requests");
                              }}
                              className={`flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${active ? "bg-secondary text-foreground" : "text-muted-foreground hover:bg-muted/50 hover:text-foreground"}`}
                            >
                              <Icon className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-xs font-medium text-foreground">{item.title}</span>
                                <span className="flex items-center gap-1.5 truncate text-[11px] opacity-75">
                                  <span className="tabular-nums">{numberPrefix}{item.number}</span>
                                  {draft && <span className="rounded bg-muted px-1 text-[10px]">Draft</span>}
                                  {item.sourceBranch ? <span className="truncate">{item.sourceBranch}</span> : item.author ? <span className="truncate">{item.author}</span> : null}
                                </span>
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="space-y-2 px-2 py-3">
            <p className="text-xs text-muted-foreground">
              {hasFilters ? `No matching ${noun}.` : `No open ${noun}.`}
            </p>
            {(filter !== "all" || effectiveAuthor !== null) && (
              <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={resetView}>
                Reset filters
              </Button>
            )}
          </div>
        )}
      </nav>
    </section>
  );
}
