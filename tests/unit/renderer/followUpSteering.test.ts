import assert from "node:assert/strict";
import test from "node:test";
import { willSteerFollowUp } from "@/components/app/logic/followUpSteering";
import type { ConversationRun } from "@shared/types/conversation/contracts.types";

function makeRun(overrides: Partial<ConversationRun> = {}): ConversationRun {
  return {
    id: "run-1",
    conversationId: "conv-1",
    instruction: "Work",
    provider: { kind: "claude", instanceId: "local", model: "claude-sonnet", permissionPolicy: "default", reasoning: null },
    attemptId: "attempt-1",
    nativeTurnId: "turn-1",
    state: "running",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    failure: null,
    usage: null,
    review: "pending",
    ...overrides
  };
}

test("willSteerFollowUp returns false when followUp is queue or there is no active run", () => {
  assert.equal(willSteerFollowUp({ followUp: "queue", nativeSteering: true, active: makeRun() }), false);
  assert.equal(willSteerFollowUp({ followUp: "queue", nativeSteering: false, active: makeRun() }), false);
  assert.equal(willSteerFollowUp({ followUp: "steer", nativeSteering: false, active: null }), false);
});

test("willSteerFollowUp matches native steering rules when provider supports native steering", () => {
  assert.equal(willSteerFollowUp({ followUp: "steer", nativeSteering: true, active: makeRun({ state: "running" }) }), true);
  assert.equal(willSteerFollowUp({ followUp: "steer", nativeSteering: true, active: makeRun({ state: "starting" }) }), false);
  assert.equal(willSteerFollowUp({ followUp: "steer", nativeSteering: true, active: makeRun({ state: "running", action: "compact" }) }), false);
  assert.equal(willSteerFollowUp({ followUp: "steer", nativeSteering: true, active: makeRun({ state: "running" }), hasPendingRequests: true }), false);
});

test("willSteerFollowUp matches force-steer rules when provider does not support native steering", () => {
  assert.equal(willSteerFollowUp({ followUp: "steer", nativeSteering: false, active: makeRun({ state: "starting" }) }), true);
  assert.equal(willSteerFollowUp({ followUp: "steer", nativeSteering: false, active: makeRun({ state: "running" }) }), true);
  assert.equal(willSteerFollowUp({ followUp: "steer", nativeSteering: false, active: makeRun({ state: "awaiting-approval" }) }), true);
  assert.equal(willSteerFollowUp({ followUp: "steer", nativeSteering: false, active: makeRun({ state: "awaiting-input" }) }), true);
  assert.equal(willSteerFollowUp({ followUp: "steer", nativeSteering: false, active: makeRun({ state: "stopping" }) }), false);
  assert.equal(willSteerFollowUp({ followUp: "steer", nativeSteering: false, active: makeRun({ state: "recovering" }) }), false);
});
