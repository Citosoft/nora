import assert from "node:assert/strict";
import test from "node:test";
import { settleMissedOccurrences } from "@main/scheduling/missed";
import { ROUTINE_MISSED_COUNT_LIMIT } from "@shared/bots/routines/contracts";
import type { RoutineSchedule } from "@shared/types/bots/routines.types";

const hourly: RoutineSchedule = { kind: "interval", amount: 1, unit: "hours", anchorAt: "2026-11-15T00:00:00.000Z" };
const base = { schedule: hourly, timezone: "UTC", nextRunAt: "2026-11-15T01:00:00.000Z" };

test("skip drops every missed occurrence and resumes after now", () => {
  const result = settleMissedOccurrences({ ...base, missedPolicy: "skip", now: new Date("2026-11-15T03:30:00.000Z") });
  assert.deepEqual(result, {
    kind: "settle", deactivate: false, nextRunAt: "2026-11-15T04:00:00.000Z",
    record: { scheduledFor: base.nextRunAt, count: 3, until: "2026-11-15T03:00:00.000Z" }
  });
});

test("run-once keeps the newest due occurrence and records the rest", () => {
  const result = settleMissedOccurrences({ ...base, missedPolicy: "run-once", now: new Date("2026-11-15T03:30:00.000Z") });
  assert.deepEqual(result, {
    kind: "settle", deactivate: false, nextRunAt: "2026-11-15T03:00:00.000Z",
    record: { scheduledFor: base.nextRunAt, count: 2, until: "2026-11-15T02:00:00.000Z" }
  });
});

test("run-once with a single missed occurrence records nothing", () => {
  const result = settleMissedOccurrences({ ...base, missedPolicy: "run-once", now: new Date("2026-11-15T01:30:00.000Z") });
  assert.deepEqual(result, { kind: "settle", deactivate: false, nextRunAt: "2026-11-15T01:00:00.000Z", record: null });
});

test("a single skipped occurrence has no until", () => {
  const result = settleMissedOccurrences({ ...base, missedPolicy: "skip", now: new Date("2026-11-15T01:30:00.000Z") });
  assert.equal(result.kind === "settle" && result.record?.count, 1);
  assert.equal(result.kind === "settle" && result.record?.until, null);
});

test("truncated counts report the cap and do not subtract the run-once occurrence", () => {
  const now = new Date(Date.parse(base.nextRunAt) + (ROUTINE_MISSED_COUNT_LIMIT + 50) * 3_600_000);
  const result = settleMissedOccurrences({ ...base, missedPolicy: "run-once", now });
  assert.equal(result.kind, "settle");
  if (result.kind === "settle") assert.equal(result.record?.count, ROUTINE_MISSED_COUNT_LIMIT);
});

test("a missed one-time schedule is recorded and deactivated under skip, kept under run-once", () => {
  const once: RoutineSchedule = { kind: "once", date: "2026-11-15", time: "01:00" };
  const input = { schedule: once, timezone: "UTC", nextRunAt: base.nextRunAt, now: new Date("2026-11-15T05:00:00.000Z") };
  assert.deepEqual(settleMissedOccurrences({ ...input, missedPolicy: "skip" }), {
    kind: "settle", deactivate: true, nextRunAt: null, record: { scheduledFor: base.nextRunAt, count: 1, until: null }
  });
  assert.deepEqual(settleMissedOccurrences({ ...input, missedPolicy: "run-once" }), { kind: "keep" });
});

test("daily schedules stay on local wall-clock time across a DST change", () => {
  const daily: RoutineSchedule = { kind: "daily", time: "09:00" };
  const result = settleMissedOccurrences({ schedule: daily, timezone: "America/New_York", missedPolicy: "skip",
    nextRunAt: "2026-11-01T13:00:00.000Z", now: new Date("2026-11-01T14:00:00.000Z") });
  // 09:00 EDT is 13:00Z on Nov 1; the next day's 09:00 is EST (14:00Z).
  assert.equal(result.kind === "settle" && result.nextRunAt, "2026-11-02T14:00:00.000Z");
});
