import { test } from "node:test";
import assert from "node:assert/strict";
import { definition, loopFixture, stage, until, workflowResult } from "./fixture";
import { createPersonalApprovals, expiryResult } from "@main/loops/personalApprovals";
import { renderTemplate } from "@main/loops/stepData";
import type { LoopRoleDefinition } from "@shared/appTypes";

const base = { toolId: "", model: null, instructions: "" };
const condition: LoopRoleDefinition = { ...base, id: "route", name: "Urgent?", kind: "condition", type: "condition",
  expression: "steps.classify.output.urgent", whenTrue: "notify", whenFalse: null };
const action: LoopRoleDefinition = { ...base, type: "connector-action", kind: "connector-action", id: "notify",
  name: "Notify", connectorId: "chat", toolName: "send", arguments: { urgent: "{{steps.classify.output.urgent}}", text: "Task: {{trigger.objective}}" } };
const approval: LoopRoleDefinition = { ...base, kind: "approval", type: "approval", id: "confirm", name: "Confirm",
  instructions: "Approve {{trigger.objective}}?", approval: { approver: { kind: "me" } } };

for (const urgent of [true, false]) test("JSONata routes structured agent output, urgent = " + urgent, async () => {
  let calls = 0;
  const f = loopFixture({ definition: definition([stage("classify"), condition, stage("skip"), action]),
    execute: async ({ prompt }) => {
      const result = workflowResult(prompt);
      return { ...result, failure: null, status: "completed", report: { ...result.report, output: { urgent } } };
    },
    connectors: () => ({ available: () => [], call: async (id, tool, args, context) => {
      calls++;
      assert.deepEqual([id, tool, args], ["chat", "send", { urgent: true, text: "Task: Ship" }]);
      assert.equal(context.subject.workspaceId, "project");
      assert.equal(context.caller.kind, "workflow");
      return { content: [], structuredContent: { sent: true } };
    } })
  });
  const run = await f.start();
  await until(() => f.runs.get(run.id)?.status === "completed");
  const results = f.runs.get(run.id)?.iterations[0].results;
  assert.equal(calls, urgent ? 1 : 0);
  assert.deepEqual(results?.map(item => item.roleId), urgent ? ["classify", "route", "notify"] : ["classify", "route"]);
  if (urgent) assert.deepEqual(results?.at(-1)?.output, { sent: true });
});

test("a missing field or backward branch fails closed", () => {
  assert.throws(() => renderTemplate("{{steps.missing.output}}", { steps: {}, trigger: {} }), /Missing workflow value/);
  assert.throws(() => definition([action, condition]), /later stage/);
});

test("an uncertain connector call cannot be replayed on resume", async () => {
  let calls = 0;
  const f = loopFixture({ definition: definition([{ ...action, arguments: {} }]),
    connectors: () => ({ available: () => [], call: async () => { calls++; throw new Error("Connection lost"); } }) });
  const run = await f.start();
  await until(() => f.runs.get(run.id)?.status === "paused");
  await assert.rejects(f.runner.resumeRun(run.projectId, run.id), /may already have run/);
  assert.equal(calls, 1);
});

test("personal approval renders the message and accepts only the current decision once", async () => {
  const personalApprovals = createPersonalApprovals();
  const f = loopFixture({ definition: definition([approval]), personalApprovals });
  const run = await f.start();
  await until(() => !!f.runs.get(run.id)?.personalApproval);
  const pending = f.runs.get(run.id)?.personalApproval;
  assert.ok(pending);
  assert.equal(pending.message, "Approve Ship?");
  personalApprovals.respond(pending.id, true);
  assert.throws(() => personalApprovals.respond(pending.id, false), /no longer/);
  await until(() => f.runs.get(run.id)?.status === "completed");
  assert.equal(f.runs.get(run.id)?.personalApproval, null);
});

test("approval expiry follows the configured policy", async () => {
  const approver = { kind: "me" as const };
  assert.equal(expiryResult({ approver, onTimeout: "approve" }, "Review").outcome, "approve");
  assert.equal(expiryResult({ approver, onTimeout: "reject" }, "Review").outcome, "changes_requested");
  assert.throws(() => expiryResult({ approver }, "Review"), /expired/);
  const saved = definition([{ ...approval, approval: { approver, onTimeout: "cancel", expiresInHours: 1 } }]);
  saved.limits.maxDurationMs = 3 * 3600000;
  const f = loopFixture({ definition: saved, personalApprovals: createPersonalApprovals(),
    nowIso: () => new Date(Date.now() - 2 * 3600000).toISOString() });
  const run = await f.start();
  await until(() => f.runs.get(run.id)?.status === "cancelled");
});
