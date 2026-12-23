export type UsageRangeDays = 7 | 30 | 90;

export interface UsageDayPoint {
  day: string;
  runs: number;
  failedRuns: number;
  activeMembers: number;
}
