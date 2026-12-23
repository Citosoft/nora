import { formatUsageCosts, formatUsageCount, formatUsageDuration, usageRange } from "@shared/org-server/usageInsights";
import type { UsageSummary, UsageSummaryQuery } from "@shared/types/org-server/usage.types";
import type { UsageDayPoint, UsageRangeDays } from "@shared/types/org-server/usageInsights.types";
import { csvText } from "./csv";
import type { UsageMetric, UsagePeriods } from "@/types/usage.types";

const DAY_MS = 24 * 60 * 60 * 1000;

/** The chosen range and the equal range just before it. */
export function usagePeriodQueries(days: UsageRangeDays, now: number): { readonly current: UsageSummaryQuery; readonly previous: UsageSummaryQuery } {
  return { current: usageRange(days, now), previous: usageRange(days, now - days * DAY_MS) };
}

function change(current: number, previous: number, days: number): string | null {
  if (previous === 0) return null;
  const percent = Math.round(((current - previous) / previous) * 100);
  if (percent === 0) return `Same as previous ${days} days`;
  return `${percent > 0 ? "Up" : "Down"} ${Math.abs(percent)}% on previous ${days} days`;
}

const failureRate = ({ runs, failedRuns }: UsageSummary["totals"]): string =>
  runs === 0 ? "None" : new Intl.NumberFormat(undefined, { style: "percent", maximumFractionDigits: 1 }).format(failedRuns / runs);

/** Costs are compared only when both periods report the same single currency. */
function costChange({ current, previous }: UsagePeriods, days: number): string | null {
  const [now, ...moreNow] = current.totals.costs;
  const [before, ...moreBefore] = previous.totals.costs;
  if (!now || !before || moreNow.length + moreBefore.length > 0 || now.currency !== before.currency) return null;
  return change(now.amount, before.amount, days);
}

export function usageMetrics(periods: UsagePeriods, days: UsageRangeDays): readonly UsageMetric[] {
  const { totals, scope } = periods.current;
  const before = periods.previous.totals;
  const tokens = totals.inputTokens + totals.outputTokens;
  return [
    { label: "AI turns", value: formatUsageCount(totals.runs), change: change(totals.runs, before.runs, days) },
    scope === "org"
      ? { label: "Active members", value: formatUsageCount(totals.activeMembers), change: change(totals.activeMembers, before.activeMembers, days) }
      : { label: "Time spent working", value: formatUsageDuration(totals.durationMs), change: change(totals.durationMs, before.durationMs, days) },
    { label: "Tokens", value: formatUsageCount(tokens), change: change(tokens, before.inputTokens + before.outputTokens, days) },
    { label: "Reported cost", value: formatUsageCosts(totals.costs), change: costChange(periods, days) },
    { label: "Failed turns", value: failureRate(totals), change: before.runs === 0 ? null : `${failureRate(before)} in previous ${days} days` }
  ];
}

/** A round axis maximum and its steps, so gridlines land on whole numbers. */
export function axisTicks(max: number): readonly number[] {
  const target = Math.max(1, max) / 4;
  const magnitude = 10 ** Math.floor(Math.log10(target));
  const step = Math.max(1, [1, 2, 5, 10].map((factor) => factor * magnitude).find((value) => value >= target) ?? target);
  const count = Math.max(1, Math.ceil(max / step));
  return Array.from({ length: count + 1 }, (_, index) => index * step);
}

export function usageCsv(points: readonly UsageDayPoint[], includeMembers: boolean): string {
  const header = ["day", "ai_turns", "failed_turns", ...(includeMembers ? ["active_members"] : [])];
  const rows = points.map((point) => [point.day, point.runs, point.failedRuns, ...(includeMembers ? [point.activeMembers] : [])]);
  return csvText([header, ...rows]);
}
