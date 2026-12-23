import { useMemo, useState } from "react";
import { RefreshCw } from "lucide-react";
import { useOrgUsageSummary } from "@/components/app/hooks/useOrgUsageSummary";
import { formatUsageCount, USAGE_RANGE_OPTIONS } from "@shared/org-server/usageInsights";
import { categoryRows, memberRows, modelRows, originLabel, toolRows } from "@/components/app/logic/organizations/usageRows";
import { BotAvatar } from "@/components/app/shared/BotAvatar";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import type { OrgInsightsPanelProps, UsageRankedRow } from "@/components/app/types/organizations.types";
import type { UsageRangeDays } from "@shared/types/org-server/usageInsights.types";
import type { UsageSummary } from "@shared/types/org-server/usage.types";
import { UsageDayChart } from "./insights/UsageDayChart";
import { UsageRankedList } from "./insights/UsageRankedList";
import { UsageSharingNotice } from "./insights/UsageSharingNotice";
import { UsageStatTiles } from "./insights/UsageStatTiles";

function originRows(summary: UsageSummary): UsageRankedRow[] {
  return summary.byOrigin.slice(0, 8).map((entry) => ({
    key: `${entry.origin}\n${entry.botName ?? ""}`,
    label: entry.botName
      ? <span className="flex min-w-0 items-center gap-2">{entry.botAvatar ? <BotAvatar avatar={entry.botAvatar} size={18} /> : null}<span className="truncate">{originLabel(entry)}</span></span>
      : originLabel(entry),
    value: entry.runs,
    valueLabel: formatUsageCount(entry.runs)
  }));
}

function InsightsBody({ summary, orgName }: { summary: UsageSummary; orgName: string }) {
  const lists = useMemo(() => ({
    categories: categoryRows(summary), origins: originRows(summary), models: modelRows(summary), tools: toolRows(summary), members: memberRows(summary)
  }), [summary]);
  const showMembers = summary.scope === "org";
  return (
    <div className="space-y-4">
      <UsageStatTiles totals={summary.totals} scope={summary.scope} />
      <UsageDayChart summary={summary} />
      <div className="grid gap-3 lg:grid-cols-2">
        <UsageRankedList title="What the work was" rows={lists.categories} emptyText="No AI turns in this period." />
        <UsageRankedList title="Bots and thread kinds" rows={lists.origins} emptyText="No AI turns in this period." />
        <UsageRankedList title="Models" rows={lists.models} emptyText="No AI turns in this period." />
        <UsageRankedList title="Connector and tool use" rows={lists.tools} emptyText="No tools were used in this period." />
      </div>
      {showMembers ? (
        summary.memberView === "named"
          ? <UsageRankedList title="Members" rows={lists.members} emptyText="No members used AI in this period." />
          : <p className="text-xs text-muted-foreground">{orgName} shows team totals only. Owners and admins can choose to show members by name in Governance.</p>
      ) : null}
      <UsageSharingNotice orgName={orgName} memberView={summary.memberView} />
    </div>
  );
}

/** Org AI usage: everyone's for owners and admins, your own for everyone else. */
export function OrgInsightsPanel({ selected }: OrgInsightsPanelProps) {
  const [days, setDays] = useState<UsageRangeDays>(30);
  const { state, reload } = useOrgUsageSummary(selected, days);
  const scope = state.status === "ready" ? state.summary.scope : null;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs leading-5 text-muted-foreground">
          {scope === "self" ? "Your AI usage in " : "How AI is being used across "}{selected.org.name}, from finished turns in members' Nora sessions.
        </p>
        <div className="flex items-center gap-2">
          <Select aria-label="Time range" value={String(days)}
            onChange={(event) => setDays(USAGE_RANGE_OPTIONS.find((option) => String(option) === event.target.value) ?? 30)}>
            {USAGE_RANGE_OPTIONS.map((option) => <option key={option} value={String(option)}>Last {option} days</option>)}
          </Select>
          <Button type="button" variant="ghost" size="icon" className="size-8" aria-label="Refresh usage" onClick={reload}>
            <RefreshCw className="size-3.5" aria-hidden="true" />
          </Button>
        </div>
      </div>
      {state.status === "loading" ? <div className="py-6 text-sm text-muted-foreground">Loading usage…</div> : null}
      {state.status === "error" ? <p role="alert" className="text-sm text-destructive">{state.message}</p> : null}
      {state.status === "ready" ? <InsightsBody summary={state.summary} orgName={selected.org.name} /> : null}
    </div>
  );
}
