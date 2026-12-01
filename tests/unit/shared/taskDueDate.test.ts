import assert from "node:assert/strict";
import test from "node:test";
import { daysUntilDue, localDateKey, normalizeTaskDueDate, taskDueStatus } from "@shared/tasks/taskDueDate";

test("due dates normalize to real calendar dates, taking the date part of timestamps", () => {
  assert.equal(normalizeTaskDueDate("2026-12-10"), "2026-12-10");
  assert.equal(normalizeTaskDueDate(" 2026-12-10T17:00:00.000Z "), "2026-12-10");
  assert.equal(normalizeTaskDueDate(new Date("2026-12-10T00:00:00Z")), "2026-12-10");
  assert.equal(normalizeTaskDueDate("2026-02-29"), null);
  assert.equal(normalizeTaskDueDate("2028-02-29"), "2028-02-29");
  assert.equal(normalizeTaskDueDate("12/10/2026"), null);
  assert.equal(normalizeTaskDueDate(20261210), null);
});

test("due status compares calendar days", () => {
  assert.equal(daysUntilDue("2026-12-10", "2026-12-01"), 9);
  assert.equal(taskDueStatus("2026-11-30", "2026-12-01"), "overdue");
  assert.equal(taskDueStatus("2026-12-01", "2026-12-01"), "today");
  assert.equal(taskDueStatus("2026-12-08", "2026-12-01"), "soon");
  assert.equal(taskDueStatus("2026-12-09", "2026-12-01"), "later");
});

test("today is the local calendar date", () => {
  const now = new Date(2026, 11, 1, 23, 59);
  assert.equal(localDateKey(now.getTime()), "2026-12-01");
});
