import assert from "node:assert/strict";
import { test } from "node:test";
import type { ForgeWorkflowJobLog, ForgeWorkflowLogSection, ForgeWorkflowRunJobDetail } from "@shared/appTypes";
import { parseAnsiSegments, stripAnsiText } from "@/components/app/logic/ansiText";
import {
  buildWorkflowJobStepRows,
  countWorkflowLogMatches,
  formatWorkflowJobLogText,
  pickAutoExpandedStepRowId
} from "@/components/app/logic/forgeWorkflowRunSteps";

const ESC = "\u001b";

function section(overrides: Partial<ForgeWorkflowLogSection> & { id: string; name: string }): ForgeWorkflowLogSection {
  return { stepNumber: null, durationMs: null, open: false, hasErrors: false, lines: [], omittedLineCount: 0, ...overrides };
}

function job(overrides: Partial<ForgeWorkflowRunJobDetail> = {}): ForgeWorkflowRunJobDetail {
  return { id: "1", name: "test", status: "completed", conclusion: "failure", startedAt: null, completedAt: null, webUrl: null, steps: [], ...overrides };
}

test("parseAnsiSegments keeps colour, bold and dim runs and drops non-styling sequences", () => {
  assert.deepEqual(parseAnsiSegments(`${ESC}[0K${ESC}[32;1mok${ESC}[0m plain ${ESC}[91mbad${ESC}[39m ${ESC}[2mdim`), [
    { text: "ok", color: "green", bold: true, dim: false },
    { text: " plain ", color: null, bold: false, dim: false },
    { text: "bad", color: "red", bold: false, dim: false },
    { text: " ", color: null, bold: false, dim: false },
    { text: "dim", color: null, bold: false, dim: true }
  ]);
  assert.deepEqual(parseAnsiSegments(`${ESC}[38;5;3mwarn${ESC}[38;2;1;2;3m rgb`).map((s) => [s.text, s.color]), [["warn", "yellow"], [" rgb", null]]);
  assert.equal(stripAnsiText(`${ESC}[31mred${ESC}[0m`), "red");
});

test("buildWorkflowJobStepRows matches GitHub steps to log sections and opens the failing step", () => {
  const ghJob = job({
    steps: [
      { id: "1", number: 1, name: "Set up job", status: "completed", conclusion: "success", startedAt: null, completedAt: null },
      { id: "2", number: 2, name: "Run tests", status: "completed", conclusion: "failure", startedAt: null, completedAt: null },
      { id: "3", number: 3, name: "Deploy", status: "completed", conclusion: "skipped", startedAt: null, completedAt: null }
    ]
  });
  const log: ForgeWorkflowJobLog = {
    state: "ready",
    jobId: "1",
    sections: [
      section({ id: "a", name: "Set up job", stepNumber: 1, lines: [{ text: "runner", kind: "output" }] }),
      section({ id: "b", name: "Run tests", stepNumber: 2, hasErrors: true, lines: [{ text: "FAIL app", kind: "output" }, { text: `${ESC}[31mexit 1`, kind: "error" }] })
    ]
  };

  const rows = buildWorkflowJobStepRows(ghJob, log, 0);
  assert.deepEqual(rows.map((row) => [row.number, row.tone, row.section?.id ?? null]), [[1, "success", "a"], [2, "failure", "b"], [3, "skipped", null]]);
  assert.equal(pickAutoExpandedStepRowId(rows), "step:2");
  assert.equal(countWorkflowLogMatches(rows, " EXIT "), 1);
  assert.equal(formatWorkflowJobLogText("test", rows), "# test\n\n## 1. Set up job\nrunner\n\n## 2. Run tests\nFAIL app\nexit 1");

  const pending = buildWorkflowJobStepRows(ghJob, null, 0);
  assert.equal(pending.length, 3);
  assert.equal(pickAutoExpandedStepRowId(pending), null);
});

test("buildWorkflowJobStepRows turns GitLab log sections into steps with inferred status", () => {
  const log: ForgeWorkflowJobLog = {
    state: "ready",
    jobId: "1",
    sections: [
      section({ id: "a", name: "Preparing", durationMs: 4000, lines: [{ text: "docker", kind: "output" }] }),
      section({ id: "b", name: "Script", durationMs: 65000, lines: [{ text: "$ npm test", kind: "command" }] })
    ]
  };
  const failed = buildWorkflowJobStepRows(job(), log, 0);
  assert.deepEqual(failed.map((row) => [row.number, row.name, row.tone, row.durationLabel]), [
    [1, "Preparing", "success", "4s"],
    [2, "Script", "failure", "1m 5s"]
  ]);

  const runningLog: ForgeWorkflowJobLog = { ...log, sections: [section({ id: "c", name: "Script", open: true, lines: [{ text: "…", kind: "output" }] })] };
  assert.equal(buildWorkflowJobStepRows(job({ status: "running", conclusion: null }), runningLog, 0)[0]?.tone, "running");
  assert.deepEqual(buildWorkflowJobStepRows(job(), { state: "unavailable", jobId: "1", message: "none" }, 0), []);
});
