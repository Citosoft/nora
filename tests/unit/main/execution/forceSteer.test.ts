import assert from "node:assert/strict";
import test from "node:test";
import { fixture } from "./fixture";

test("force-steer-queued interrupts the active turn and immediately starts the chosen queued item once it settles", (t) => {
  const f = fixture(t);
  f.create();
  f.submit("run-1");
  f.update({ kind: "started", eventId: "s1", nativeConversationId: "thread", nativeTurnId: "t1" }, "run-1");
  f.submit("run-2");
  f.submit("run-3");

  f.command({ kind: "force-steer-queued", commandId: "fs-1", conversationId: "conversation", runId: "run-3" });
  assert.equal(f.snapshot().runs.find((r) => r.id === "run-1")?.state, "stopping");
  assert.equal(f.snapshot().conversation.queuePaused, false);
  assert.equal(f.snapshot().conversation.priorityRunId, "run-3");
  assert.ok(f.store.unfinishedEffects().some((e) => e.action.kind === "interrupt" && e.runId === "run-1"));

  f.update({ kind: "finished", eventId: "f1", status: "interrupted", failure: null, usage: null }, "run-1");
  assert.equal(f.snapshot().runs.find((r) => r.id === "run-3")?.state, "starting");
  assert.equal(f.snapshot().runs.find((r) => r.id === "run-2")?.state, "queued");
  assert.equal(f.snapshot().conversation.priorityRunId, undefined);
  assert.equal(f.snapshot().conversation.queuePaused, false);
});

test("submitting a new message while an interrupted run is stopping starts it automatically once stopping finishes", (t) => {
  const f = fixture(t);
  f.create();
  f.submit("run-1");
  f.update({ kind: "started", eventId: "s1", nativeConversationId: "thread", nativeTurnId: "t1" }, "run-1");
  f.command({ kind: "interrupt", commandId: "stop-1", conversationId: "conversation", runId: "run-1" });
  assert.equal(f.snapshot().conversation.queuePaused, true);

  f.submit("run-2");
  assert.equal(f.snapshot().conversation.queuePaused, false);
  assert.equal(f.snapshot().conversation.priorityRunId, "run-2");

  f.update({ kind: "finished", eventId: "f1", status: "interrupted", failure: null, usage: null }, "run-1");
  assert.equal(f.snapshot().runs.find((r) => r.id === "run-2")?.state, "starting");
  assert.equal(f.snapshot().conversation.priorityRunId, undefined);
});

test("recover advances idle non-paused conversations with queued runs", (t) => {
  const f = fixture(t);
  f.create();
  f.submit("run-1");
  f.update({ kind: "started", eventId: "s1", nativeConversationId: "thread", nativeTurnId: "t1" }, "run-1");
  f.submit("run-2");
  // Simulate a run finished, queue paused cleared, or idle state with queued run.
  f.command({ kind: "interrupt", commandId: "stop-1", conversationId: "conversation", runId: "run-1" });
  f.update({ kind: "finished", eventId: "f1", status: "interrupted", failure: null, usage: null }, "run-1");
  assert.equal(f.snapshot().runs.find((r) => r.id === "run-2")?.state, "queued");
  assert.equal(f.snapshot().conversation.queuePaused, true);

  // Force-steer on an already-idle paused queue immediately starts the chosen run.
  f.command({ kind: "force-steer-queued", commandId: "fs-idle", conversationId: "conversation", runId: "run-2" });
  assert.equal(f.snapshot().runs.find((r) => r.id === "run-2")?.state, "starting");
  assert.equal(f.snapshot().conversation.queuePaused, false);
});
