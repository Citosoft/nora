import { formatUsageCount, formatUsageCosts, formatUsageDuration, usageOriginLabel, USAGE_CATEGORY_LABELS } from "@shared/org-server/usageInsights";
import type { UsageSummary } from "@shared/types/org-server/usage.types";
import type { UsageRankedRow } from "@/components/app/types/organizations.types";

const TOP = 8;
const failedDetail = (failed: number): string | undefined => (failed ? `${failed} failed` : undefined);

export const categoryRows = (summary: UsageSummary): UsageRankedRow[] => summary.byCategory.slice(0, TOP).map((entry) => ({
  key: entry.category, label: USAGE_CATEGORY_LABELS[entry.category], value: entry.runs,
  valueLabel: formatUsageCount(entry.runs), detail: failedDetail(entry.failedRuns) }));

export const modelRows = (summary: UsageSummary): UsageRankedRow[] => summary.byModel.slice(0, TOP).map((entry) => ({
  key: `${entry.provider}\n${entry.model ?? ""}`, label: entry.model ?? entry.provider, value: entry.runs,
  valueLabel: formatUsageCount(entry.runs), detail: `${formatUsageCount(entry.inputTokens + entry.outputTokens)} tokens` }));

export const toolRows = (summary: UsageSummary): UsageRankedRow[] => summary.byTool.slice(0, TOP).map((entry) => ({
  key: entry.name, label: entry.name, value: entry.calls, valueLabel: `${formatUsageCount(entry.calls)} calls`,
  detail: failedDetail(entry.failed) }));

export const memberRows = (summary: UsageSummary): UsageRankedRow[] => summary.byMember.slice(0, TOP * 2).map((entry) => ({
  key: entry.userId, label: entry.name ?? "Former or unnamed member", value: entry.runs, valueLabel: formatUsageCount(entry.runs),
  detail: [formatUsageDuration(entry.durationMs), entry.costs.length ? formatUsageCosts(entry.costs) : null].filter(Boolean).join(" · ") }));

/** Thread kinds without a bot, labelled; bot rows are rendered with their avatar by the panel. */
export const originLabel = (entry: UsageSummary["byOrigin"][number]): string => entry.botName ?? usageOriginLabel(entry.origin);
