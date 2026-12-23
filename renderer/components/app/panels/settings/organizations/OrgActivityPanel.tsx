import { useMemo } from "react";
import { Building2, CheckCircle2, Link2, Package, Users } from "lucide-react";
import { presentActivityEvent } from "@shared/org-server/activityPresentation";
import { SettingsCard } from "@/components/app/panels/settings/settingsUi";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { ActivityCategory } from "@shared/types/org-server/activity.types";
import type { OrgActivityPanelProps } from "@/components/app/types/organizations.types";

function categoryIcon(category: ActivityCategory) {
  switch (category) {
    case "org": return Building2;
    case "member": return Users;
    case "invite": return Link2;
    case "library": return Package;
    case "approval": return CheckCircle2;
  }
}

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

export function OrgActivityPanel({ events, members, hasMore, loadingMore, onLoadMore }: OrgActivityPanelProps) {
  const presented = useMemo(
    () => events.map((event) => presentActivityEvent(event, members)),
    [events, members]
  );

  if (presented.length === 0) {
    return (
      <SettingsCard label="Organisation activity">
        <div className="px-5 py-8 text-center text-sm text-muted-foreground">
          No team activity yet. New members, shared items and approvals will appear here.
        </div>
      </SettingsCard>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>Updates live as your team works together. Private chats and account data are never shared here.</span>
        <Badge variant="outline" className="shrink-0 gap-1.5 font-normal">
          <span className="size-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
          Live
        </Badge>
      </div>
      <SettingsCard label="Organisation activity">
        <ul className="divide-y divide-border/60">
          {presented.map((entry) => {
            const Icon = categoryIcon(entry.category);
            return (
              <li key={entry.seq} className="flex items-start gap-3 px-5 py-3.5">
                <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                  <Icon className="size-3.5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-sm text-foreground">
                    <span>{entry.summary}</span>
                    {entry.detail ? <Badge variant="secondary" className="text-[11px]">{entry.detail}</Badge> : null}
                  </div>
                  <div className="mt-0.5 text-xs text-muted-foreground">{formatTimestamp(entry.at)}</div>
                </div>
              </li>
            );
          })}
        </ul>
      </SettingsCard>
      {hasMore ? (
        <div className="flex justify-center">
          <Button type="button" variant="outline" size="sm" disabled={loadingMore} onClick={() => void onLoadMore()}>
            {loadingMore ? "Loading…" : "Load older activity"}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
