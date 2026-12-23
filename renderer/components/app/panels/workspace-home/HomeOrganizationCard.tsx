import { organizationInitials, roleLabel } from "@shared/org-server/memberPresentation";
import { ArrowUpRight, Building2, Check, ChevronDown, Library, Users } from "lucide-react";
import { useHomeOrganizationSummary } from "@/components/app/hooks/useHomeOrganizationSummary";
import { formatLibraryBreakdown } from "@/components/app/logic/organizations/homeSummary";
import { orgRefKey, serverDisplayHost } from "@/components/app/logic/organizations/orgSelection";
import type { HomeOrganizationCardProps } from "@/components/app/types/workspace-home/home.types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PopoverMenu, PopoverMenuItem } from "@/components/ui/popover-menu";
import { ThreadAge } from "../threads/ThreadAge";

export function HomeOrganizationCard({ now }: HomeOrganizationCardProps) {
  const summary = useHomeOrganizationSummary();
  if (!summary) return null;

  const { selected, orgs, memberCount, libraryCounts, recentActivity, loading, selectOrg, openSettings } = summary;
  const initials = organizationInitials(selected.org.name);
  const selectedKey = orgRefKey({ server: selected.server, orgId: selected.org.id });
  const libraryBreakdown = libraryCounts ? formatLibraryBreakdown(libraryCounts) : "";

  return (
    <section aria-labelledby="home-org-heading" className="rounded-xl border bg-card p-4 space-y-3">
      <div className="flex items-start gap-2.5">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-muted/60 text-xs font-semibold text-foreground">
          {initials || <Building2 className="size-4 text-muted-foreground" aria-hidden="true" />}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            {orgs.length > 1 ? (
              <PopoverMenu
                align="start"
                label="Switch active organisation"
                widthClassName="w-60"
                trigger={
                  <button
                    type="button"
                    id="home-org-heading"
                    className="inline-flex min-w-0 max-w-full items-center gap-1 rounded-md text-left text-sm font-semibold hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span className="truncate">{selected.org.name}</span>
                    <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                  </button>
                }
              >
                {orgs.map((entry) => {
                  const key = orgRefKey({ server: entry.server, orgId: entry.org.id });
                  const active = key === selectedKey;
                  return (
                    <PopoverMenuItem
                      key={key}
                      onSelect={() => selectOrg({ server: entry.server, orgId: entry.org.id })}
                    >
                      <Check className={`size-3.5 shrink-0 ${active ? "opacity-100" : "opacity-0"}`} aria-hidden="true" />
                      <span className="min-w-0 flex-1 truncate">{entry.org.name}</span>
                      <span className="shrink-0 text-[11px] text-muted-foreground">{roleLabel(entry.org.role)}</span>
                    </PopoverMenuItem>
                  );
                })}
              </PopoverMenu>
            ) : (
              <h2 id="home-org-heading" className="truncate text-sm font-semibold">
                {selected.org.name}
              </h2>
            )}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
            <Badge variant="secondary" className="h-4 px-1.5 text-[10px] font-medium">
              {roleLabel(selected.org.role)}
            </Badge>
            {!selected.isNoraCloud && (
              <span className="truncate">{serverDisplayHost(selected.server)}</span>
            )}
          </div>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-7 shrink-0"
          aria-label="Open organisation settings"
          tooltip="Open organisation"
          onClick={openSettings}
        >
          <ArrowUpRight className="size-3.5" aria-hidden="true" />
        </Button>
      </div>

      {loading && memberCount === null && libraryCounts === null ? (
        <p role="status" className="text-xs text-muted-foreground">Loading organisation details…</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={openSettings}
              className="flex items-center gap-2 rounded-lg border border-border/60 bg-muted/30 px-2.5 py-2 text-left transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Users className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span className="min-w-0">
                <span className="block text-xs font-semibold tabular-nums leading-tight">
                  {memberCount ?? "—"}
                </span>
                <span className="block truncate text-[11px] text-muted-foreground">
                  {memberCount === 1 ? "Member" : "Members"}
                </span>
              </span>
            </button>
            <button
              type="button"
              onClick={openSettings}
              title={libraryBreakdown || undefined}
              className="flex items-center gap-2 rounded-lg border border-border/60 bg-muted/30 px-2.5 py-2 text-left transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Library className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span className="min-w-0">
                <span className="block text-xs font-semibold tabular-nums leading-tight">
                  {libraryCounts ? libraryCounts.total : "—"}
                </span>
                <span className="block truncate text-[11px] text-muted-foreground">
                  {libraryBreakdown || "Shared items"}
                </span>
              </span>
            </button>
          </div>

          {recentActivity.length > 0 && (
            <div className="border-t pt-2.5 space-y-1.5">
              <p className="text-[11px] font-medium text-muted-foreground">Recent team activity</p>
              <ul className="space-y-1.5">
                {recentActivity.map((event) => (
                  <li key={event.seq} className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="min-w-0 truncate text-foreground/90" title={event.summary}>
                      {event.summary}
                    </span>
                    <ThreadAge updatedAt={event.at} now={now} className="shrink-0 text-[11px] text-muted-foreground" />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </section>
  );
}
