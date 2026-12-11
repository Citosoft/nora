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

test("preferred force-steer interrupts a running turn atomically on submit and preserves retry identity", (t) => {
  const f = fixture(t);
  f.create();
  f.submit("run-1");
  f.update({ kind: "started", eventId: "s1", nativeConversationId: "thread", nativeTurnId: "t1" }, "run-1");

  const command = { kind: "submit" as const, commandId: "follow-up", conversationId: "conversation", runId: "run-2", instruction: "Change direction" };
  const receipt = f.engine.execute(command, { steerFollowUp: "force" });
  assert.equal(f.snapshot().runs.find((r) => r.id === "run-1")?.state, "stopping");
  assert.equal(f.snapshot().runs.find((r) => r.id === "run-2")?.state, "queued");
  assert.equal(f.snapshot().conversation.priorityRunId, "run-2");
  assert.equal(f.snapshot().conversation.queuePaused, false);
  assert.equal(f.store.unfinishedEffects().filter((e) => e.action.kind === "interrupt" && e.runId === "run-1").length, 1);

  assert.deepEqual(f.engine.execute(command, { steerFollowUp: "none" }), receipt);
  assert.equal(f.store.unfinishedEffects().filter((e) => e.action.kind === "interrupt").length, 1);

  f.update({ kind: "finished", eventId: "f1", status: "interrupted", failure: null, usage: null }, "run-1");
  assert.equal(f.snapshot().runs.find((r) => r.id === "run-2")?.state, "starting");
  assert.equal(f.snapshot().conversation.priorityRunId, undefined);
});

test("preferred force-steer replaces an unstarted turn immediately and does not force-end an already stopping turn", (t) => {
  const f = fixture(t);
  f.create();
  f.submit("run-1");

  f.engine.execute({ kind: "submit", commandId: "fs-start", conversationId: "conversation", runId: "run-2", instruction: "Urgent" }, { steerFollowUp: "force" });
  assert.equal(f.snapshot().runs.find((r) => r.id === "run-1")?.state, "interrupted");
  assert.equal(f.snapshot().runs.find((r) => r.id === "run-2")?.state, "starting");

  f.update({ kind: "started", eventId: "s2", nativeConversationId: "thread", nativeTurnId: "t2" }, "run-2");
  f.command({ kind: "interrupt", commandId: "stop-2", conversationId: "conversation", runId: "run-2" });
  assert.equal(f.snapshot().runs.find((r) => r.id === "run-2")?.state, "stopping");

  f.engine.execute({ kind: "submit", commandId: "after-stop", conversationId: "conversation", runId: "run-3", instruction: "Next" }, { steerFollowUp: "force" });
  assert.equal(f.snapshot().runs.find((r) => r.id === "run-2")?.state, "stopping");
  assert.equal(f.snapshot().runs.find((r) => r.id === "run-3")?.state, "queued");
  assert.equal(f.snapshot().conversation.priorityRunId, "run-3");
});

test("preferred force-steer never interrupts active work for action submissions like compact", (t) => {
  const f = fixture(t);
  f.create();
  f.submit("run-1");
  f.update({ kind: "started", eventId: "s1", nativeConversationId: "thread", nativeTurnId: "t1" }, "run-1");

  f.engine.execute({ kind: "submit", commandId: "compact-1", conversationId: "conversation", runId: "compact-1", instruction: "Compact", action: "compact" }, { steerFollowUp: "force" });
  assert.equal(f.snapshot().runs.find((r) => r.id === "run-1")?.state, "running");
  assert.equal(f.snapshot().runs.find((r) => r.id === "compact-1")?.state, "queued");
});
