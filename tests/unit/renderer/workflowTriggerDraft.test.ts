import assert from "node:assert/strict";
import test from "node:test";
import { workflowDraftFromDefinition, workflowPayloadFromDraft, newWorkflowDraft } from "@/components/app/logic/workflowDraft";
import { loopTriggerDraft, loopTriggerFromDraft, newLoopTriggerDraft } from "@/components/app/logic/workflowTriggerDraft";
import { summarizeLoopTrigger } from "@/components/app/logic/workflowTriggerSummary";
import { workflowChainSources, workflowPollConnectors } from "@/components/app/logic/workflowTriggerSources";
import type { LoopDefinition } from "@shared/types/loop.types";
import type { LoopTrigger } from "@shared/types/loopTrigger.types";
import type { Connector } from "@shared/types/connectors/connectors.types";

const NOW = new Date("2026-03-04T10:00:00Z");
const CONNECTOR_ID = "6f1c1d0e-2f4b-4c52-9d3e-0a1b2c3d4e5f";

function definition(id: string, trigger: LoopTrigger, triggerEnabled = false): LoopDefinition {
  return { id, projectId: "p", name: `Flow ${id}`, description: "", goalHint: "", defaultGoal: "", stages: [], trigger, triggerEnabled, createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-02T00:00:00Z",
    limits: { maxIterations: 3, maxDurationMs: 3_600_000, roleTimeoutMs: 1_200_000 } };
}

test("a new workflow is manual and switched off", () => {
  const payload = workflowPayloadFromDraft(newWorkflowDraft("loop-1", "claude", NOW), NOW);
  assert.deepEqual(payload.trigger, { kind: "manual" });
  assert.equal(payload.triggerEnabled, false);
  assert.equal("createdAt" in payload, false);
});

test("manual never saves as enabled, even if the switch was on before", () => {
  const draft = { ...newLoopTriggerDraft(NOW), enabled: true };
  const payload = workflowPayloadFromDraft({ ...newWorkflowDraft("loop-1", "claude", NOW), trigger: draft }, NOW);
  assert.equal(payload.triggerEnabled, false);
});

test("a schedule trigger round-trips through the draft", () => {
  const trigger: LoopTrigger = { kind: "schedule", schedule: { kind: "weekly", weekday: 2, time: "08:30" }, timezone: "Europe/London", missedPolicy: "run-once" };
  const draft = loopTriggerDraft(trigger, true, NOW);
  assert.equal(draft.trigger, "schedule");
  assert.deepEqual(loopTriggerFromDraft(draft, NOW), { ok: true, trigger });
});

test("a one-time schedule always runs when Nora reopens", () => {
  const draft = { ...newLoopTriggerDraft(NOW), trigger: "schedule" as const, kind: "once" as const, missedPolicy: "skip" as const };
  const result = loopTriggerFromDraft(draft, NOW);
  assert.ok(result.ok && result.trigger.kind === "schedule" && result.trigger.missedPolicy === "run-once");
});

test("a connector poll trigger round-trips and rejects incomplete drafts", () => {
  const trigger: LoopTrigger = { kind: "connector-poll", connectorId: CONNECTOR_ID, tool: "list_issues", args: { state: "open" }, select: "issues", idField: "id", pollMinutes: 30 };
  assert.deepEqual(loopTriggerFromDraft(loopTriggerDraft(trigger, false, NOW), NOW), { ok: true, trigger });
  const blank = { ...newLoopTriggerDraft(NOW), trigger: "connector-poll" as const };
  assert.deepEqual(loopTriggerFromDraft(blank, NOW), { ok: false, error: "Choose a connector." });
});

test("a chained trigger needs a source workflow", () => {
  const blank = { ...newLoopTriggerDraft(NOW), trigger: "workflow-finished" as const };
  assert.equal(loopTriggerFromDraft(blank, NOW).ok, false);
  const trigger: LoopTrigger = { kind: "workflow-finished", workflowId: "a", outcome: "any" };
  assert.deepEqual(loopTriggerFromDraft(loopTriggerDraft(trigger, true, NOW), NOW), { ok: true, trigger });
});

test("an existing definition loads into a draft and saves back with its trigger and creation time", () => {
  const trigger: LoopTrigger = { kind: "workflow-finished", workflowId: "a", outcome: "completed" };
  const draft = workflowDraftFromDefinition(definition("b", trigger, true), NOW);
  assert.equal(draft.trigger.enabled, true);
  const payload = workflowPayloadFromDraft(draft, NOW);
  assert.deepEqual(payload.trigger, trigger);
  assert.equal(payload.triggerEnabled, true);
  assert.equal(payload.createdAt, "2026-01-01T00:00:00Z");
});

test("chain sources leave out the workflow itself and any that already follow it", () => {
  const a = definition("a", { kind: "manual" });
  const b = definition("b", { kind: "workflow-finished", workflowId: "a", outcome: "any" });
  const c = definition("c", { kind: "workflow-finished", workflowId: "b", outcome: "any" });
  const d = definition("d", { kind: "manual" });
  assert.deepEqual(workflowChainSources([a, b, c, d], "a").map((entry) => entry.id), ["d"]);
  assert.deepEqual(workflowChainSources([a, b, c, d], "c").map((entry) => entry.id), ["a", "b", "d"]);
});

test("trigger summaries read as one line", () => {
  const name = (id: string): string | null => id === "a" ? "Build" : null;
  assert.equal(summarizeLoopTrigger({ kind: "manual" }, false, name), "Manual");
  assert.equal(summarizeLoopTrigger({ kind: "schedule", schedule: { kind: "weekdays", time: "09:00" }, timezone: "UTC", missedPolicy: "skip" }, true, name), "Weekdays at 09:00 · on");
  assert.equal(summarizeLoopTrigger({ kind: "workflow-finished", workflowId: "a", outcome: "completed" }, false, name), "After \"Build\" completes · off");
  assert.equal(summarizeLoopTrigger({ kind: "workflow-finished", workflowId: "x", outcome: "any" }, true, name), "After another workflow finishes · on");
});

test("workflows poll only enabled connectors their workspace allows", () => {
  const open: Connector = { id: "1", enabled: true, access: { workspaces: { kind: "all" }, bots: { kind: "all" } } } as Connector;
  const off = { ...open, id: "2", enabled: false } as Connector;
  const elsewhere = { ...open, id: "3", access: { workspaces: { kind: "only", ids: ["other"] }, bots: { kind: "all" } } } as Connector;
  assert.deepEqual(workflowPollConnectors([open, off, elsewhere], "p").map((entry) => entry.id), ["1"]);
});
