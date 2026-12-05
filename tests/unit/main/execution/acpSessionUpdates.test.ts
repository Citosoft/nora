import assert from "node:assert/strict";
import test from "node:test";
import {
  acpCompactionMilestoneText,
  acpConfigOptionControlDelta,
  acpContextReading,
  acpModeControlDelta,
  applyAcpCompactionSummaryChunk,
  applyAcpCompactionUpdate,
  normalizeAcpAvailableCommands,
  normalizeAcpTitle,
  supportsAcpSetTitle
} from "@main/providers/acp/sessionUpdates";
import { decideUpdate } from "@main/execution/decideUpdate";
import { fixture } from "./fixture";

test("acpContextReading maps valid usage_update and rejects invalid windows", () => {
  assert.deepEqual(acpContextReading({ used: 1200.4, size: 200000 }), {
    usedTokens: 1200,
    windowTokens: 200000,
    inputTokens: 1200,
    cachedInputTokens: 0,
    outputTokens: 0
  });
  assert.equal(acpContextReading({ used: 100, size: 0 }), null);
  assert.equal(acpContextReading({ used: 100, size: -5 }), null);
  assert.equal(acpContextReading({ used: Number.NaN, size: 1000 }), null);
});

test("acpModeControlDelta and acpConfigOptionControlDelta report only changed selections", () => {
  const current = { model: "m1", reasoning: "low", permissionPolicy: "ask" };
  assert.equal(acpModeControlDelta({ currentModeId: "ask" }, current), null);
  assert.deepEqual(acpModeControlDelta({ currentModeId: "code" }, current), { permissionPolicy: "code" });

  assert.equal(acpConfigOptionControlDelta({
    configOptions: [
      { id: "model", name: "Model", category: "model", type: "select", currentValue: "m1", options: [{ value: "m1", name: "M1" }] },
      { id: "effort", name: "Effort", category: "thought_level", type: "select", currentValue: "low", options: [{ value: "low", name: "Low" }] }
    ]
  }, current), null);

  assert.deepEqual(acpConfigOptionControlDelta({
    configOptions: [
      { id: "model", name: "Model", category: "model", type: "select", currentValue: "m2", options: [{ value: "m2", name: "M2" }] },
      { id: "effort", name: "Effort", category: "thought_level", type: "select", currentValue: "high", options: [{ value: "high", name: "High" }] },
      { id: "mode", name: "Mode", category: "mode", type: "select", currentValue: "code", options: [{ value: "code", name: "Code" }] }
    ]
  }, current), { model: "m2", reasoning: "high", permissionPolicy: "code" });
});

test("normalizeAcpTitle and supportsAcpSetTitle gate and sanitize titles", () => {
  assert.equal(normalizeAcpTitle("  Fix auth bug  "), "Fix auth bug");
  assert.equal(normalizeAcpTitle("   "), null);
  assert.equal(normalizeAcpTitle(null), null);
  assert.equal(normalizeAcpTitle("a".repeat(80))?.length, 60);

  assert.equal(supportsAcpSetTitle(undefined), false);
  assert.equal(supportsAcpSetTitle({ sessionCapabilities: {} }), false);
  assert.equal(supportsAcpSetTitle({ sessionCapabilities: { setTitle: null } as Record<string, unknown> }), false);
  assert.equal(supportsAcpSetTitle({ sessionCapabilities: { setTitle: {} } as Record<string, unknown> }), true);
});

test("normalizeAcpAvailableCommands captures command metadata and filters empty names", () => {
  assert.deepEqual(normalizeAcpAvailableCommands([
    { name: "  review  ", description: " Review diff ", input: { hint: " path " } },
    { name: "compact", description: "Compact context", input: null },
    { name: "   ", description: "Ignored" }
  ]), [
    { name: "review", description: "Review diff", inputHint: "path" },
    { name: "compact", description: "Compact context", inputHint: null }
  ]);
});

test("compaction updates and summary chunks produce consistent milestone text", () => {
  const t0 = "2026-10-21T10:00:00.000Z";
  const t1 = "2026-10-21T10:00:05.000Z";
  let state = applyAcpCompactionUpdate(undefined, { compactionId: "c1", status: "in_progress" }, t0);
  assert.equal(acpCompactionMilestoneText(state), "Compacting conversation context…");

  state = applyAcpCompactionSummaryChunk(state, { compactionId: "c1", content: { type: "text", text: "Kept API " } }, t1);
  state = applyAcpCompactionSummaryChunk(state, { compactionId: "c1", content: { type: "text", text: "decisions." } }, t1);
  assert.equal(state.createdAt, t0);
  assert.equal(acpCompactionMilestoneText(state), "Compacting conversation context: Kept API decisions.");

  state = applyAcpCompactionUpdate(state, { compactionId: "c1", status: "completed" }, t1);
  assert.equal(acpCompactionMilestoneText(state), "Context compacted: Kept API decisions.");

  const cleared = applyAcpCompactionUpdate(state, { compactionId: "c1", status: "completed", summary: null }, t1);
  assert.equal(acpCompactionMilestoneText(cleared), "Context compacted");

  const failed = applyAcpCompactionUpdate(undefined, { compactionId: "c2", status: "failed", error: "token limit" }, t1);
  assert.equal(acpCompactionMilestoneText(failed), "Context compaction failed: token limit");

  const cancelled = applyAcpCompactionUpdate(undefined, { compactionId: "c3", status: "cancelled" }, t1);
  assert.equal(acpCompactionMilestoneText(cancelled), "Context compaction cancelled");
});

test("decideUpdate applies controls sync and gates agent titles to prompt-derived titles only", (t) => {
  const f = fixture(t);
  const binding = { kind: "opencode" as const, instanceId: "local", model: "m1", reasoning: "low", permissionPolicy: "ask" };
  f.command({
    kind: "create", commandId: "create-conv", conversationId: "conversation", title: "Fix login redirect bug", parentId: null, provider: binding,
    workspace: { environmentId: "local", projectId: "project", checkoutId: "checkout", path: "/test/checkout", branch: "main", access: "write" }
  });
  f.command({ kind: "submit", commandId: "submit-1", conversationId: "conversation", runId: "run", instruction: "Fix login redirect bug" });
  const snap = f.snapshot();
  const run = snap.runs[0];
  const base = { conversationId: "conversation", runId: run.id, attemptId: run.attemptId };

  // Controls sync updates binding without creating effects (no echo loop).
  const controlsDecision = decideUpdate(snap, { ...base, eventId: "ctrl-1", kind: "controls", model: "m2", permissionPolicy: "code" },
    { now: "2026-10-21T10:01:00.000Z", environmentId: "local", state: snap, admission: f.store });
  assert.equal(controlsDecision.effects.length, 0);
  assert.equal(controlsDecision.events.length, 1);
  assert.equal(controlsDecision.events[0].kind, "conversation");
  if (controlsDecision.events[0].kind === "conversation") {
    assert.equal(controlsDecision.events[0].conversation.provider.model, "m2");
    assert.equal(controlsDecision.events[0].conversation.provider.permissionPolicy, "code");
    assert.equal(controlsDecision.events[0].conversation.provider.reasoning, "low");
  }

  // Title update succeeds when thread still has its prompt-derived title.
  const titleDecision = decideUpdate(snap, { ...base, eventId: "title-1", kind: "title", title: "Login Redirect Fix" },
    { now: "2026-10-21T10:01:00.000Z", environmentId: "local", state: snap, admission: f.store });
  assert.equal(titleDecision.events.length, 1);
  if (titleDecision.events[0].kind === "conversation") {
    assert.equal(titleDecision.events[0].conversation.title, "Login Redirect Fix");
  }

  // Title update is ignored once the user explicitly renamed the thread.
  const renamedSnap = { ...snap, conversation: { ...snap.conversation, title: "User Custom Title" } };
  const blockedDecision = decideUpdate(renamedSnap, { ...base, eventId: "title-2", kind: "title", title: "Agent Override" },
    { now: "2026-10-21T10:01:00.000Z", environmentId: "local", state: renamedSnap, admission: f.store });
  assert.equal(blockedDecision.events.length, 0);
});
