import assert from "node:assert/strict";
import test from "node:test";
import { describeTaskDue } from "@/components/app/logic/tasks/taskDue";

test("due dates are described relative to today", () => {
  assert.deepEqual([describeTaskDue("2026-11-28", "2026-12-01").label, describeTaskDue("2026-11-28", "2026-12-01").status], ["Overdue 3d", "overdue"]);
  assert.equal(describeTaskDue("2026-12-01", "2026-12-01").label, "Due today");
  assert.equal(describeTaskDue("2026-12-02", "2026-12-01").label, "Due tomorrow");
  assert.match(describeTaskDue("2026-12-04", "2026-12-01").label, /^Due \S+$/);
  assert.match(describeTaskDue("2027-01-20", "2026-12-01").label, /2027/);
});
