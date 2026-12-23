import type { ReactNode } from "react";
import type { UsageSummary } from "@shared/types/org-server/usage.types";
import type { UsageDayPoint } from "@shared/types/org-server/usageInsights.types";

export interface UsagePeriods {
  readonly current: UsageSummary;
  /** The same number of days immediately before. */
  readonly previous: UsageSummary;
}

export interface UsageMetric {
  readonly label: string;
  readonly value: string;
  /** Change from the previous period, such as "Up 12% on previous 30 days"; null when there is nothing to compare. */
  readonly change: string | null;
}

export interface UsageDayChartProps {
  readonly points: readonly UsageDayPoint[];
  readonly showMembers: boolean;
}

export interface BreakdownRow {
  readonly key: string;
  readonly label: ReactNode;
  readonly value: number;
  readonly detail: string | null;
}

export interface UsageBreakdownProps {
  readonly title: string;
  readonly unit: string;
  readonly rows: readonly BreakdownRow[];
  readonly emptyText: string;
}
