import { formatUsageCosts, formatUsageCount, formatUsageDuration } from "@/components/app/logic/organizations/usageInsights";
import type { UsageSummary } from "@shared/types/org-server/usage.types";

function StatTile({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div className="rounded-xl border border-border/70 bg-card px-4 py-3">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-xl font-semibold tabular-nums text-foreground">{value}</dd>
      {detail ? <dd className="mt-0.5 text-xs text-muted-foreground">{detail}</dd> : null}
    </div>
  );
}

/** Headline totals for the range: a number per tile, no chart. */
export function UsageStatTiles({ totals, scope }: Pick<UsageSummary, "totals" | "scope">) {
  const failedShare = totals.runs ? Math.round((totals.failedRuns / totals.runs) * 100) : 0;
  return (
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <StatTile label="AI turns" value={formatUsageCount(totals.runs)} detail={totals.runs ? `${failedShare}% failed` : undefined} />
      {scope === "org"
        ? <StatTile label="Active members" value={formatUsageCount(totals.activeMembers)} />
        : <StatTile label="Time agents worked" value={formatUsageDuration(totals.durationMs)} />}
      <StatTile label="Tokens" value={formatUsageCount(totals.inputTokens + totals.outputTokens)}
        detail={`${formatUsageCount(totals.inputTokens)} in · ${formatUsageCount(totals.outputTokens)} out`} />
      <StatTile label="Reported cost" value={formatUsageCosts(totals.costs)} detail="Where providers report it" />
    </dl>
  );
}
