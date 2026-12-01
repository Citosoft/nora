import assert from "node:assert/strict";
import { test } from "node:test";
import type { ForgeWorkflowRunDetail, ForgeWorkflowRunJobDetail } from "@shared/appTypes";
import { getForgeWorkflowRunTimingParts } from "@/components/app/logic/formatForgeWorkflowRunTiming";
import {
  formatForgeWorkflowStatusLabel,
  pickDefaultForgeWorkflowJobId,
  resolveForgeWorkflowStatusTone,
  summarizeForgeWorkflowJobs
} from "@/components/app/logic/forgeWorkflowRunUi";

function makeJob(overrides: Partial<ForgeWorkflowRunJobDetail> & { id: string }): ForgeWorkflowRunJobDetail {
  return {
    name: `Job ${overrides.id}`,
    status: "completed",
    conclusion: "success",
    startedAt: null,
    completedAt: null,
    webUrl: null,
    steps: [],
    ...overrides
  };
}

function makeRun(jobs: ForgeWorkflowRunJobDetail[]): ForgeWorkflowRunDetail {
  return {
    id: 7,
    name: "CI",
    status: "completed",
    conclusion: "success",
    branch: "main",
    event: "push",
    createdAt: "2026-11-30T10:00:00Z",
    updatedAt: "2026-11-30T10:10:00Z",
    webUrl: "https://github.com/org/repo/actions/runs/7",
    jobs
  };
}

test("resolveForgeWorkflowStatusTone prefers the conclusion and covers GitHub and GitLab states", () => {
  assert.equal(resolveForgeWorkflowStatusTone("success", "completed"), "success");
  assert.equal(resolveForgeWorkflowStatusTone(null, "success"), "success");
  assert.equal(resolveForgeWorkflowStatusTone("failure", "completed"), "failure");
  assert.equal(resolveForgeWorkflowStatusTone(null, "failed"), "failure");
  assert.equal(resolveForgeWorkflowStatusTone("cancelled", "completed"), "cancelled");
  assert.equal(resolveForgeWorkflowStatusTone("skipped", "completed"), "skipped");
  assert.equal(resolveForgeWorkflowStatusTone(null, "manual"), "skipped");
  assert.equal(resolveForgeWorkflowStatusTone(null, "in_progress"), "running");
  assert.equal(resolveForgeWorkflowStatusTone(null, "running"), "running");
  assert.equal(resolveForgeWorkflowStatusTone(null, "queued"), "queued");
  assert.equal(resolveForgeWorkflowStatusTone(null, "waiting_for_resource"), "queued");
  assert.equal(resolveForgeWorkflowStatusTone(null, "completed"), "neutral");
});

test("formatForgeWorkflowStatusLabel humanises provider status strings", () => {
  assert.equal(formatForgeWorkflowStatusLabel("timed_out", "completed"), "Timed out");
  assert.equal(formatForgeWorkflowStatusLabel(null, "in_progress"), "In progress");
});

test("summarizeForgeWorkflowJobs and pickDefaultForgeWorkflowJobId focus failures, then in-flight work", () => {
  const jobs = [
    makeJob({ id: "a" }),
    makeJob({ id: "b", status: "in_progress", conclusion: null }),
    makeJob({ id: "c", conclusion: "failure" })
  ];
  assert.deepEqual(summarizeForgeWorkflowJobs(jobs), { total: 3, passed: 1, failed: 1, inFlight: 1 });
  assert.equal(pickDefaultForgeWorkflowJobId(jobs), "c");
  assert.equal(pickDefaultForgeWorkflowJobId(jobs.slice(0, 2)), "b");
  assert.equal(pickDefaultForgeWorkflowJobId(jobs.slice(0, 1)), "a");
  assert.equal(pickDefaultForgeWorkflowJobId([]), null);
});

test("getForgeWorkflowRunTimingParts spans earliest start to latest finish, or elapsed time while running", () => {
  const done = makeRun([
    makeJob({ id: "a", startedAt: "2026-11-30T10:00:00Z", completedAt: "2026-11-30T10:02:00Z" }),
    makeJob({ id: "b", startedAt: "2026-11-30T10:01:00Z", completedAt: "2026-11-30T10:05:30Z" })
  ]);
  const doneParts = getForgeWorkflowRunTimingParts(done, Date.parse("2026-11-30T11:00:00Z"));
  assert.equal(doneParts.durationLabel, "5m 30s");
  assert.equal(doneParts.isRunning, false);

  const running = makeRun([makeJob({ id: "a", status: "in_progress", conclusion: null, startedAt: "2026-11-30T10:00:00Z" })]);
  const runningParts = getForgeWorkflowRunTimingParts(running, Date.parse("2026-11-30T10:00:45Z"));
  assert.equal(runningParts.durationLabel, "45s");
  assert.equal(runningParts.isRunning, true);

  assert.equal(getForgeWorkflowRunTimingParts(makeRun([makeJob({ id: "a" })]), 0).durationLabel, null);
});
