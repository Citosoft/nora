import assert from "node:assert/strict";
import test from "node:test";
import { formatUsageCosts, formatUsageDuration, usageDayPoints, usageRange } from "@/components/app/logic/organizations/usageInsights";
import { memberRows, originLabel } from "@/components/app/logic/organizations/usageRows";
import type { UsageSummary } from "@shared/types/org-server/usage.types";

const summary = (extra: Partial<UsageSummary> = {}): UsageSummary => ({
  from: "2026-12-09", to: "2026-12-11", scope: "org", memberView: "named",
  totals: { runs: 3, failedRuns: 1, inputTokens: 10, outputTokens: 5, durationMs: 60_000, costs: [], activeMembers: 2 },
  byDay: [{ day: "2026-12-10", runs: 3, failedRuns: 1, activeMembers: 2 }],
  byMember: [], byCategory: [], byModel: [], byOrigin: [], byTool: [], ...extra
});

test("a range covers the last N UTC days including today", () => {
  assert.deepEqual(usageRange(7, Date.parse("2026-12-11T23:30:00Z")), { from: "2026-12-05", to: "2026-12-11" });
  assert.deepEqual(usageRange(30, Date.parse("2026-03-01T00:00:00Z")), { from: "2026-01-31", to: "2026-03-01" });
});

test("quiet days appear as zero so the chart keeps its time axis", () => {
  assert.deepEqual(usageDayPoints(summary()).map((point) => [point.day, point.runs]),
    [["2026-12-09", 0], ["2026-12-10", 3], ["2026-12-11", 0]]);
});

test("costs show per currency, tiny spend stays visible, and no report says so", () => {
  assert.equal(formatUsageCosts([]), "Not reported");
  assert.match(formatUsageCosts([{ currency: "USD", amount: 0.004 }]), /0\.004/);
  assert.match(formatUsageCosts([{ currency: "USD", amount: 12.5 }, { currency: "EUR", amount: 1 }]), /12\.50.*·/);
});

test("durations read as minutes then hours", () => {
  assert.equal(formatUsageDuration(5 * 60_000), "5m");
  assert.equal(formatUsageDuration(125 * 60_000), "2h 5m");
  assert.equal(formatUsageDuration(120 * 60_000), "2h");
});

test("rows name bots, thread kinds and members who have left", () => {
  assert.equal(originLabel({ origin: "bot", botName: "Brand Writer", botAvatar: null, runs: 1, failedRuns: 0 }), "Brand Writer");
  assert.equal(originLabel({ origin: "workflow", botName: null, botAvatar: null, runs: 1, failedRuns: 0 }), "Workflows");
  const [row] = memberRows(summary({ byMember: [{ userId: "user_123456789", name: null, runs: 2, failedRuns: 0, durationMs: 0, costs: [] }] }));
  assert.equal(row?.label, "Former or unnamed member");
});
