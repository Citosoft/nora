import assert from "node:assert/strict";
import test from "node:test";
import type { ForgeRepoSummary } from "@shared/appTypes";
import { createForgeRemoteOps } from "@main/orchestrator/forgeRemote";
import { parseGithubJobLog } from "@main/orchestrator/forge-remote/workflow-logs/githubJobLog";
import { parseGitlabJobLog } from "@main/orchestrator/forge-remote/workflow-logs/gitlabJobLog";
import { MAX_WORKFLOW_LOG_SECTION_LINES } from "@main/orchestrator/forge-remote/workflow-logs/logSections";

const ESC = "\u001b";

function githubStep(number: number, name: string, startedAt: string | null, completedAt: string | null, conclusion: string | null = "success") {
  return { number, name, conclusion, startedAt, completedAt };
}

test("parseGithubJobLog splits a job log into steps by timestamp and group markers", () => {
  const steps = [
    githubStep(1, "Set up job", "2026-11-30T10:00:00Z", "2026-11-30T10:00:01Z"),
    githubStep(2, "Run actions/checkout@v4", "2026-11-30T10:00:02Z", "2026-11-30T10:00:02Z"),
    githubStep(3, "Run npm test", "2026-11-30T10:00:02Z", "2026-11-30T10:00:05Z", "failure"),
    githubStep(4, "Upload coverage", null, null, "skipped"),
    githubStep(5, "Complete job", "2026-11-30T10:00:10Z", "2026-11-30T10:00:10Z")
  ];
  const log = [
    "﻿2026-11-30T10:00:00.1000000Z Current runner version: '2.320.0'",
    "2026-11-30T10:00:01.5000000Z ##[group]Operating System",
    "2026-11-30T10:00:01.6000000Z Ubuntu",
    "2026-11-30T10:00:01.7000000Z ##[endgroup]",
    "2026-11-30T10:00:02.1000000Z ##[group]Run actions/checkout@v4",
    "2026-11-30T10:00:02.2000000Z [command]/usr/bin/git init",
    "2026-11-30T10:00:02.3000000Z ##[endgroup]",
    "2026-11-30T10:00:02.8000000Z ##[group]Run npm test",
    "2026-11-30T10:00:03.0000000Z FAIL src/app.test.ts",
    "2026-11-30T10:00:05.0000000Z ##[error]Process completed with exit code 1.",
    "2026-11-30T10:00:10.2000000Z Cleaning up orphan processes",
    ""
  ].join("\n");

  const sections = parseGithubJobLog("42", log, steps);

  assert.deepEqual(sections.map((section) => [section.stepNumber, section.lines.map((line) => line.text)]), [
    [1, ["Current runner version: '2.320.0'", "Operating System", "Ubuntu"]],
    [2, ["Run actions/checkout@v4", "/usr/bin/git init"]],
    [3, ["Run npm test", "FAIL src/app.test.ts", "Process completed with exit code 1."]],
    [5, ["Cleaning up orphan processes"]]
  ]);
  assert.deepEqual(sections[1]?.lines.map((line) => line.kind), ["group", "command"]);
  assert.equal(sections[2]?.hasErrors, true);
  assert.equal(sections[0]?.hasErrors, false);
});

test("parseGithubJobLog keeps everything in one section when no step timing is known", () => {
  const sections = parseGithubJobLog("1", "2026-11-30T10:00:00.0000000Z hello\nplain line", []);
  assert.equal(sections.length, 1);
  assert.equal(sections[0]?.name, "Job output");
  assert.deepEqual(sections[0]?.lines.map((line) => line.text), ["hello", "plain line"]);
});

test("parseGithubJobLog keeps only the tail of very long steps", () => {
  const lines = Array.from({ length: MAX_WORKFLOW_LOG_SECTION_LINES + 5 }, (_, index) => `2026-11-30T10:00:00.0000000Z line ${index}`);
  const [section] = parseGithubJobLog("1", lines.join("\n"), [githubStep(1, "Build", "2026-11-30T10:00:00Z", "2026-11-30T10:00:01Z")]);
  assert.equal(section?.omittedLineCount, 5);
  assert.equal(section?.lines.length, MAX_WORKFLOW_LOG_SECTION_LINES);
  assert.equal(section?.lines[0]?.text, "line 5");
});

test("parseGitlabJobLog turns trace sections into named steps with durations", () => {
  const trace = [
    `${ESC}[0KRunning with gitlab-runner 17.0.0${ESC}[0;m`,
    `${ESC}[0Ksection_start:1700000000:prepare_executor\r${ESC}[0K${ESC}[0K${ESC}[36;1mPreparing the "docker" executor${ESC}[0;m`,
    "Using Docker executor",
    `${ESC}[0Ksection_end:1700000004:prepare_executor\r${ESC}[0K`,
    `${ESC}[0Ksection_start:1700000005:step_script\r${ESC}[0K${ESC}[0K${ESC}[36;1mExecuting "step_script" stage${ESC}[0;m`,
    `${ESC}[32;1m$ npm test${ESC}[0;m`,
    "Downloading 10%\rDownloading 100%",
    `${ESC}[0Ksection_start:1700000006:nested[collapsed=true]\r${ESC}[0KInner group`,
    "inner output",
    `${ESC}[0Ksection_end:1700000007:nested\r${ESC}[0K`,
    `${ESC}[0Ksection_end:1700000020:step_script\r${ESC}[0K`,
    `${ESC}[0Ksection_start:1700000021:upload_artifacts\r${ESC}[0KUploading artifacts`,
    `${ESC}[31;1mERROR: Job failed: exit code 1${ESC}[0;m`
  ].join("\n");

  const sections = parseGitlabJobLog("9", trace);

  assert.deepEqual(sections.map((section) => [section.name, section.durationMs, section.open]), [
    ["Job output", null, false],
    ['Preparing the "docker" executor', 4000, false],
    ['Executing "step_script" stage', 15000, false],
    ["Uploading artifacts", null, true]
  ]);
  const script = sections[2];
  assert.deepEqual(script?.lines.map((line) => [line.kind, line.text.replace(/\u001b\[[0-9;]*m/g, "")]), [
    ["command", "$ npm test"],
    ["output", "Downloading 100%"],
    ["group", "Inner group"],
    ["output", "inner output"]
  ]);
  assert.equal(sections[3]?.hasErrors, true);
  assert.equal(sections.every((section) => section.stepNumber === null), true);
});

const githubRepo: ForgeRepoSummary = {
  provider: "github",
  host: "github.com",
  owner: "owner",
  name: "repo",
  fullName: "owner/repo",
  webUrl: "https://github.com/owner/repo"
};

test("fetchForgeWorkflowJobLogForRepo explains missing GitHub logs and rejects non-numeric job ids", async (t) => {
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });
  const requested: string[] = [];
  globalThis.fetch = async (input: RequestInfo | URL): Promise<Response> => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    requested.push(url);
    if (url.endsWith("/logs")) return new Response("Not Found", { status: 404 });
    return new Response(JSON.stringify({ status: "in_progress", steps: [] }), { status: 200 });
  };

  const ops = createForgeRemoteOps(() => 0);
  const pending = await ops.fetchForgeWorkflowJobLogForRepo(githubRepo, "123", {});
  assert.equal(pending.state, "unavailable");
  assert.match(pending.state === "unavailable" ? pending.message : "", /once the job finishes/);
  assert.deepEqual(requested, [
    "https://api.github.com/repos/owner/repo/actions/jobs/123",
    "https://api.github.com/repos/owner/repo/actions/jobs/123/logs"
  ]);

  await assert.rejects(() => ops.fetchForgeWorkflowJobLogForRepo(githubRepo, "../../x", {}), /Invalid CI job id/);
});

test("fetchForgeWorkflowJobLogForRepo follows the log redirect without credentials and parses steps", async (t) => {
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });
  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    if (url.endsWith("/logs")) {
      assert.equal(init?.redirect, "manual");
      return new Response(null, { status: 302, headers: { location: "https://blob.example/log.txt?sig=1" } });
    }
    if (url.startsWith("https://blob.example/")) {
      assert.equal(init?.headers, undefined, "the GitHub token must not be sent to blob storage");
      return new Response("2026-11-30T10:00:00.5000000Z hello\n", { status: 200 });
    }
    return new Response(JSON.stringify({
      status: "completed",
      steps: [{ number: 1, name: "Set up job", status: "completed", conclusion: "success", started_at: "2026-11-30T10:00:00Z", completed_at: "2026-11-30T10:00:01Z" }]
    }), { status: 200 });
  };

  const log = await createForgeRemoteOps(() => 0).fetchForgeWorkflowJobLogForRepo(githubRepo, "7", {});
  assert.equal(log.state, "ready");
  assert.deepEqual(log.state === "ready" ? log.sections.map((section) => [section.stepNumber, section.lines[0]?.text]) : [], [[1, "hello"]]);
});
