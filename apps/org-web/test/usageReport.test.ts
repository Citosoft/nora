import { describe, expect, it } from "vitest";
import type { UsageSummary } from "@shared/types/org-server/usage.types";
import { axisTicks, usageCsv, usageMetrics, usagePeriodQueries } from "@/logic/usageReport";

function summary(runs: number, costs: UsageSummary["totals"]["costs"], scope: UsageSummary["scope"] = "org"): UsageSummary {
  return { from: "2026-12-01", to: "2026-12-07", scope, memberView: "anonymous",
    totals: { runs, failedRuns: Math.floor(runs / 10), inputTokens: runs * 10, outputTokens: 0, durationMs: 60_000, costs, activeMembers: 2 },
    byDay: [], byMember: [], byCategory: [], byModel: [], byOrigin: [], byTool: [] };
}
const metric = (label: string, current: UsageSummary, previous: UsageSummary) => usageMetrics({ current, previous }, 7).find((entry) => entry.label === label);

describe("usage report", () => {
  it("compares with the same number of days just before", () => {
    expect(usagePeriodQueries(7, Date.parse("2026-12-22T12:00:00Z"))).toEqual({
      current: { from: "2026-12-16", to: "2026-12-22" }, previous: { from: "2026-12-09", to: "2026-12-15" } });
    expect(metric("AI turns", summary(30, []), summary(20, []))?.change).toBe("Up 50% on previous 7 days");
    expect(metric("AI turns", summary(20, []), summary(20, []))?.change).toBe("Same as previous 7 days");
  });

  it("makes no comparison it cannot support", () => {
    expect(metric("AI turns", summary(30, []), summary(0, []))?.change).toBeNull();
    const usd = [{ currency: "USD", amount: 2 }];
    expect(metric("Reported cost", summary(1, usd), summary(1, [{ currency: "GBP", amount: 1 }]))?.change).toBeNull();
    expect(metric("Reported cost", summary(1, usd), summary(1, [{ currency: "USD", amount: 1 }]))?.change).toMatch(/^Up 100%/);
  });

  it("shows active members only to people who can see the whole organisation", () => {
    expect(metric("Active members", summary(1, []), summary(1, []))).toBeDefined();
    expect(metric("Active members", summary(1, [], "self"), summary(1, [], "self"))).toBeUndefined();
  });

  it("puts gridlines on whole numbers that cover the busiest day", () => {
    expect(axisTicks(0)).toEqual([0, 1]);
    expect(axisTicks(3)).toEqual([0, 1, 2, 3]);
    expect(axisTicks(187)).toEqual([0, 50, 100, 150, 200]);
  });

  it("exports one row per day", () => {
    const points = [{ day: "2026-12-01", runs: 4, failedRuns: 1, activeMembers: 2 }];
    expect(usageCsv(points, true)).toBe("day,ai_turns,failed_turns,active_members\r\n2026-12-01,4,1,2");
    expect(usageCsv(points, false)).toBe("day,ai_turns,failed_turns\r\n2026-12-01,4,1");
  });
});
