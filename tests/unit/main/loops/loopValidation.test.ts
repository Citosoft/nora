import { normalizeLoopDefinition } from "@main/loops/loopValidation";
import type { SaveLoopDefinitionPayload } from "@shared/appTypes";
import assert from "node:assert/strict";
import test from "node:test";

function payload(): SaveLoopDefinitionPayload {
  return {
    projectId: "project-1",
    definition: {
      id: "loop-1", name: " Loop ", description: "  Ship features  ",
      stages: [{ id: "writer", kind: "writer", name: " Writer ", toolId: "codex", model: null, instructions: " Implement " }],
       limits: { maxIterations: 10, maxDurationMs: 3_600_000, roleTimeoutMs: 60_000 }
    }
  };
}

test("normalizeLoopDefinition trims fields and assigns timestamps", () => {
  const result = normalizeLoopDefinition(payload(), "2026-06-09T10:00:00.000Z");
  assert.equal(result.name, "Loop");
  assert.equal(result.description, "Ship features");
  assert.equal(result.stages[0].name, "Writer");
  assert.equal(result.createdAt, "2026-06-09T10:00:00.000Z");
});

test("normalizeLoopDefinition rejects duplicate roles and invalid limits", () => {
  const duplicate = payload();
  duplicate.definition.stages.push({ id: "writer", kind: "reviewer", name: "Review", toolId: "claude", model: null, instructions: "Review" });
  assert.throws(() => normalizeLoopDefinition(duplicate, "now"), /unique/);
  const invalid = payload();
  invalid.definition.limits.maxIterations = 0;
  assert.throws(() => normalizeLoopDefinition(invalid, "now"), /between 1 and 100/);
});

test("normalizeLoopDefinition accepts payloads without a template objective", () => {
  const withoutObjective = payload();
  assert.doesNotThrow(() => normalizeLoopDefinition(withoutObjective, "now"));
});

test("normalizeLoopDefinition treats a missing description as empty and rejects oversized ones", () => {
  const missing = payload();
  delete (missing.definition as Partial<typeof missing.definition>).description;
  assert.equal(normalizeLoopDefinition(missing, "now").description, "");
  const oversized = payload();
  oversized.definition.description = "x".repeat(2_001);
  assert.throws(() => normalizeLoopDefinition(oversized, "now"), /description is too long/);
});

test("normalizeLoopDefinition normalizes model ids for thread providers", () => {
  const chosen = payload();
  chosen.definition.stages[0].model = " gpt-5-codex ";
  assert.equal(normalizeLoopDefinition(chosen, "now").stages[0].model, "gpt-5-codex");
  const blank = payload();
  blank.definition.stages[0].model = "  ";
  assert.equal(normalizeLoopDefinition(blank, "now").stages[0].model, null);
  const unsupported = payload();
  unsupported.definition.stages[0] = { ...unsupported.definition.stages[0], toolId: "amp", model: "smart" };
  assert.equal(normalizeLoopDefinition(unsupported, "now").stages[0].model, "smart");
});

test("rework destinations must refer to preceding work stages", () => {
  const input = payload();
  input.definition.stages.push({ id: "review", kind: "reviewer", name: "Review", toolId: "claude", model: null, instructions: "Inspect", reworkStageId: "writer" });
  assert.equal(normalizeLoopDefinition(input, "now").stages[1].reworkStageId, "writer");
  input.definition.stages[1].reworkStageId = "missing";
  assert.throws(() => normalizeLoopDefinition(input, "now"), /rework destination/);
  input.definition.stages[1].reworkStageId = "review";
  assert.throws(() => normalizeLoopDefinition(input, "now"), /rework destination/);
  input.definition.stages[1].reworkStageId = "writer";
  input.definition.stages[1].toolId = "goose";
  assert.equal(normalizeLoopDefinition(input, "now").stages[1].toolId, "goose");
});

test("normalizeLoopDefinition accepts organisation approval stages without a toolId and validates expiry", () => {
  const input = payload();
  input.definition.stages.push({
    id: "sign-off",
    kind: "approval",
    name: " Sign-off ",
    toolId: "",
    model: null,
    instructions: " Verify deployment readiness ",
    reworkStageId: "writer",
    approval: { approver: { kind: "role", role: "admin" }, expiresInHours: 24 }
  });
  const normalized = normalizeLoopDefinition(input, "now");
  assert.equal(normalized.stages[1]?.kind, "approval");
  assert.equal(normalized.stages[1]?.toolId, "");
  assert.equal(normalized.stages[1]?.name, "Sign-off");
  assert.deepEqual(normalized.stages[1]?.approval, { approver: { kind: "role", role: "admin" }, expiresInHours: 24 });

  input.definition.stages[1] = { ...input.definition.stages[1], approval: { approver: { kind: "role", role: "admin" }, expiresInHours: 0 } };
  assert.throws(() => normalizeLoopDefinition(input, "now"), /Approval expiry/);
});

const everyDay = { kind: "daily", time: "09:00" } as const;
const schedule = { kind: "schedule", schedule: everyDay, timezone: "Europe/London", missedPolicy: "skip" } as const;

function withTrigger(trigger: SaveLoopDefinitionPayload["definition"]["trigger"], triggerEnabled?: boolean): SaveLoopDefinitionPayload {
  const base = payload();
  return { ...base, definition: { ...base.definition, trigger, ...(triggerEnabled === undefined ? {} : { triggerEnabled }) } };
}

test("normalizeLoopDefinition defaults to a manual trigger that is never enabled", () => {
  const plain = normalizeLoopDefinition(payload(), "now");
  assert.deepEqual([plain.trigger, plain.triggerEnabled], [{ kind: "manual" }, false]);
  const manual = normalizeLoopDefinition(withTrigger({ kind: "manual" }, true), "now");
  assert.equal(manual.triggerEnabled, false);
});

test("normalizeLoopDefinition keeps automatic triggers paused unless enabled", () => {
  assert.equal(normalizeLoopDefinition(withTrigger(schedule), "now").triggerEnabled, false);
  const enabled = normalizeLoopDefinition(withTrigger(schedule, true), "now");
  assert.deepEqual([enabled.trigger, enabled.triggerEnabled], [schedule, true]);
});

test("normalizeLoopDefinition validates schedules with the routine rules", () => {
  const tooOften = { ...schedule, schedule: { kind: "interval", amount: 1, unit: "minutes", anchorAt: "2026-01-01T00:00:00.000Z" } } as const;
  assert.throws(() => normalizeLoopDefinition(withTrigger(tooOften), "now"), /Workflows can run at most every/);
  assert.throws(() => normalizeLoopDefinition(withTrigger({ ...schedule, timezone: "Mars/Base" }), "now"), /timezone "Mars\/Base"/);
  assert.throws(() => normalizeLoopDefinition(withTrigger({ kind: "schedule" } as never), "now"), /trigger is not valid/);
});

test("normalizeLoopDefinition rejects a workflow that waits for itself", () => {
  assert.throws(() => normalizeLoopDefinition(withTrigger({ kind: "workflow-finished", workflowId: "loop-1", outcome: "any" }), "now"), /after itself/);
  const other = normalizeLoopDefinition(withTrigger({ kind: "workflow-finished", workflowId: "loop-2", outcome: "completed" }, true), "now");
  assert.equal(other.triggerEnabled, true);
});

test("normalizeLoopDefinition trims the goal prompt, defaults it to empty and rejects oversized ones", () => {
  const withHint = payload();
  withHint.definition.goalHint = "  What to build?  ";
  assert.equal(normalizeLoopDefinition(withHint, "now").goalHint, "What to build?");
  assert.equal(normalizeLoopDefinition(payload(), "now").goalHint, "");
  const oversized = payload();
  oversized.definition.goalHint = "x".repeat(301);
  assert.throws(() => normalizeLoopDefinition(oversized, "now"), /goal prompt is too long/);
});

test("normalizeLoopDefinition trims the default goal, defaults it to empty and rejects oversized ones", () => {
  const withGoal = payload();
  withGoal.definition.defaultGoal = "  Write the weekly report  ";
  assert.equal(normalizeLoopDefinition(withGoal, "now").defaultGoal, "Write the weekly report");
  assert.equal(normalizeLoopDefinition(payload(), "now").defaultGoal, "");
  const oversized = payload();
  oversized.definition.defaultGoal = "x".repeat(4_001);
  assert.throws(() => normalizeLoopDefinition(oversized, "now"), /default goal is too long/);
});
