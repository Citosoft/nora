import { formatUsageCosts, formatUsageCount, formatUsageDuration, USAGE_CATEGORY_LABELS, USAGE_PRIVATE_FIELDS, USAGE_SHARED_FIELDS, usageDayPoints, usageOriginLabel } from "@shared/org-server/usageInsights";
import type { UsageSummary } from "@shared/types/org-server/usage.types";
import type { UsageRangeDays } from "@shared/types/org-server/usageInsights.types";
import { BotAvatar } from "@/components/BotAvatar";
import { DataTable } from "@/components/DataTable";
import { EmptyState } from "@/components/EmptyState";
import { usageMetrics } from "@/logic/usageReport";
import type { TableColumn } from "@/types/table.types";
import type { BreakdownRow, UsagePeriods } from "@/types/usage.types";
import { UsageBreakdown } from "./UsageBreakdown";
import { UsageDayChart } from "./UsageDayChart";

type MemberUsage = UsageSummary["byMember"][number];

const failed = (count: number): string | null => count > 0 ? `${formatUsageCount(count)} failed` : null;
const memberName = (member: MemberUsage): string => member.name ?? "Former or unnamed member";

const MEMBER_COLUMNS: readonly TableColumn<MemberUsage>[] = [
  { id: "name", header: "Name", sortValue: memberName, render: (member) => <strong>{memberName(member)}</strong> },
  { id: "turns", header: "AI turns", align: "end", sortValue: (member) => member.runs, render: (member) => member.runs.toLocaleString() },
  { id: "failed", header: "Failed", align: "end", sortValue: (member) => member.failedRuns, render: (member) => member.failedRuns.toLocaleString() },
  { id: "time", header: "Time", align: "end", sortValue: (member) => member.durationMs, render: (member) => formatUsageDuration(member.durationMs) },
  { id: "cost", header: "Reported cost", align: "end", render: (member) => formatUsageCosts(member.costs) }
];

function breakdowns(summary: UsageSummary): readonly { readonly title: string; readonly unit: string; readonly rows: readonly BreakdownRow[] }[] {
  return [
    { title: "Type of work", unit: "Turns", rows: summary.byCategory.map((entry) => ({ key: entry.category, label: USAGE_CATEGORY_LABELS[entry.category], value: entry.runs, detail: failed(entry.failedRuns) })) },
    { title: "Bots and threads", unit: "Turns", rows: summary.byOrigin.map((entry) => ({ key: `${entry.origin} ${entry.botName ?? ""}`, value: entry.runs, detail: failed(entry.failedRuns),
      label: entry.botName ? <>{entry.botAvatar && <BotAvatar avatar={entry.botAvatar} />}{entry.botName}</> : usageOriginLabel(entry.origin) })) },
    { title: "Models", unit: "Turns", rows: summary.byModel.map((entry) => ({ key: `${entry.provider} ${entry.model ?? ""}`, label: entry.model ?? entry.provider, value: entry.runs, detail: `${formatUsageCount(entry.inputTokens + entry.outputTokens)} tokens` })) },
    { title: "Connectors and tools", unit: "Calls", rows: summary.byTool.map((entry) => ({ key: entry.name, label: entry.name, value: entry.calls, detail: failed(entry.failed) })) }
  ];
}

export function UsageReport({ periods, days, orgName }: { readonly periods: UsagePeriods; readonly days: UsageRangeDays; readonly orgName: string }) {
  const { current } = periods;
  const isOrg = current.scope === "org";
  return (
    <div className="usage">
      <dl className="metrics">
        {usageMetrics(periods, days).map((metric) => <div key={metric.label}><dt>{metric.label}</dt><dd>{metric.value}{metric.change && <small>{metric.change}</small>}</dd></div>)}
      </dl>
      {current.totals.runs === 0
        ? <div className="table-frame"><EmptyState title="No AI use in this period" description={isOrg ? "Usage appears here after members finish AI turns with this organisation active in Nora." : "Your usage appears here after you finish AI turns with this organisation active in Nora."} /></div>
        : <>
            <UsageDayChart points={usageDayPoints(current)} showMembers={isOrg} />
            <div className="breakdowns">{breakdowns(current).map((entry) => <UsageBreakdown key={entry.title} {...entry} emptyText="Nothing used in this period." />)}</div>
            {isOrg && (
              <section className="usage-members">
                <h2>Members</h2>
                {current.memberView === "named"
                  ? <DataTable label="Member usage" searchLabel="Search members" rows={current.byMember} rowKey={(member) => member.userId} columns={MEMBER_COLUMNS} searchText={memberName}
                      defaultSort={{ columnId: "turns", direction: "descending" }} empty={<EmptyState title="No member usage" description="No one used AI in this period." />} />
                  : <p>{orgName} shows team totals only. An owner or admin can turn on usage by name under Governance.</p>}
              </section>
            )}
          </>}
      <details className="disclosure">
        <summary>What {orgName} receives from each member’s Nora</summary>
        <div>
          <section><h3>Sent for each finished turn</h3><ul>{USAGE_SHARED_FIELDS.map((field) => <li key={field}>{field}</li>)}</ul></section>
          <section><h3>Never sent</h3><ul>{USAGE_PRIVATE_FIELDS.map((field) => <li key={field}>{field}</li>)}</ul></section>
        </div>
      </details>
    </div>
  );
}
