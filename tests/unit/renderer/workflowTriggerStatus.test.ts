import assert from "node:assert/strict";
import test from "node:test";
import { describeTriggerStatus, formatTriggerTime } from "@/components/app/logic/workflowTriggerStatus";
import type { LoopTriggerStatus } from "@shared/types/loopTrigger.types";

const NOW = Date.parse("2026-12-14T08:00:00.000Z");
const FORMAT = { locale: "en-GB", timeZone: "UTC" };
const status = (patch: Partial<LoopTriggerStatus>): LoopTriggerStatus => ({ projectId: "p", definitionId: "d", nextRunAt: null, lastFired: null, ...patch });

test("times within a day read as a clock time and further out include the date", () => {
  assert.equal(formatTriggerTime("2026-12-14T09:00:00.000Z", NOW, FORMAT), "09:00");
  assert.match(formatTriggerTime("2026-12-18T09:00:00.000Z", NOW, FORMAT), /Fri.*18.*Dec.*09:00/);
});

test("an armed trigger shows when it runs next and what the last start did", () => {
  const lines = describeTriggerStatus(status({
    nextRunAt: "2026-12-15T09:00:00.000Z",
    lastFired: { at: "2026-12-14T07:00:00.000Z", outcome: "failed", message: "Open Sales there, then try again." }
  }), NOW, FORMAT);
  assert.deepEqual(lines.map((line) => line.tone), ["neutral", "error"]);
  assert.match(lines[0]?.text ?? "", /^Next: /);
  assert.equal(lines[1]?.text, "Failed 07:00: Open Sales there, then try again.");
});

test("started and skipped outcomes get their own wording and tone, and a past due time reads as due now", () => {
  const started = describeTriggerStatus(status({ lastFired: { at: "2026-12-14T07:30:00.000Z", outcome: "started", message: "Started automatically." } }), NOW, FORMAT);
  assert.deepEqual(started, [{ tone: "ok", text: "Last started 07:30" }]);
  const skipped = describeTriggerStatus(status({ nextRunAt: "2026-12-14T07:59:00.000Z", lastFired: { at: "2026-12-14T07:00:00.000Z", outcome: "skipped", message: "The previous run is still going." } }), NOW, FORMAT);
  assert.equal(skipped[0]?.text, "Due now");
  assert.deepEqual(skipped[1], { tone: "warning", text: "Skipped 07:00: The previous run is still going." });
});

test("there is nothing to show before the scheduler has reported", () => {
  assert.deepEqual(describeTriggerStatus(undefined, NOW, FORMAT), []);
  assert.deepEqual(describeTriggerStatus(status({}), NOW, FORMAT), []);
});
