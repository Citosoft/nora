import { formatUsageDay, usageDayPoints } from "@/components/app/logic/organizations/usageInsights";
import { Tooltip } from "@/components/ui/tooltip";
import type { UsageSummary } from "@shared/types/org-server/usage.types";

const PLOT_HEIGHT = 112;

/**
 * AI turns per day as one series of thin bars rising from a shared baseline. Each bar has a hover and focus tooltip,
 * and the same figures are available to assistive technology as a table.
 */
export function UsageDayChart({ summary }: { summary: Pick<UsageSummary, "from" | "to" | "byDay" | "scope"> }) {
  const points = usageDayPoints(summary);
  const max = Math.max(1, ...points.map((point) => point.runs));
  const first = points[0];
  const last = points.at(-1);
  return (
    <figure className="rounded-xl border border-border/70 bg-card px-4 pb-3 pt-4">
      <figcaption className="mb-3 flex items-baseline justify-between gap-2">
        <span className="text-sm font-medium text-foreground">AI turns per day</span>
        <span className="text-xs tabular-nums text-muted-foreground">Busiest day: {max}</span>
      </figcaption>
      <div aria-hidden="true" className="flex items-end gap-0.5 border-b border-border" style={{ height: PLOT_HEIGHT }}>
        {points.map((point) => (
          <Tooltip key={point.day} side="top" triggerClassName="flex h-full min-w-0 flex-1 items-end"
            content={<span className="tabular-nums">{formatUsageDay(point.day)}: {point.runs} turns
              {point.failedRuns ? `, ${point.failedRuns} failed` : ""}{summary.scope === "org" ? `, ${point.activeMembers} members` : ""}</span>}>
            <div className="w-full rounded-t-[4px] bg-primary/80 transition-colors hover:bg-primary"
              style={{ height: point.runs ? Math.max(2, (point.runs / max) * PLOT_HEIGHT) : 0 }} />
          </Tooltip>
        ))}
      </div>
      {first && last ? (
        <div aria-hidden="true" className="mt-1.5 flex justify-between text-[11px] tabular-nums text-muted-foreground">
          <span>{formatUsageDay(first.day)}</span><span>{formatUsageDay(last.day)}</span>
        </div>
      ) : null}
      <table className="sr-only">
        <caption>AI turns per day</caption>
        <thead><tr><th scope="col">Day</th><th scope="col">Turns</th><th scope="col">Failed</th></tr></thead>
        <tbody>
          {points.map((point) => (
            <tr key={point.day}><th scope="row">{formatUsageDay(point.day)}</th><td>{point.runs}</td><td>{point.failedRuns}</td></tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
