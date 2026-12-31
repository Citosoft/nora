import assert from "node:assert/strict";
import test from "node:test";
import { applyConversationEvent } from "@shared/conversations/conversationView";
import type { ConversationEvent } from "@shared/types/conversation/contracts.types";
import type { ConversationView } from "@shared/types/conversation/conversationView.types";
import { fixture } from "./fixture";

function queueOf(t: Parameters<typeof fixture>[0]) {
  const f = fixture(t);
  f.create();
  f.submit("active");
  f.update({ kind: "started", eventId: "s1", nativeConversationId: "thread", nativeTurnId: "t1" }, "active");
  for (const id of ["a", "b", "c"]) f.submit(id);
  let count = 0;
  return { ...f,
    move: (runId: string, beforeRunId: string | null) => f.command({ kind: "move-queued", commandId: `move-${count += 1}`, conversationId: "conversation", runId, beforeRunId }),
    queued: () => f.snapshot().runs.filter((run) => run.state === "queued").map((run) => run.id) };
}

test("moving a queued message changes the saved order and what runs next", (t) => {
  const f = queueOf(t);
  f.move("c", "a");
  assert.deepEqual(f.queued(), ["c", "a", "b"]);
  f.move("a", null);
  assert.deepEqual(f.queued(), ["c", "b", "a"]);
  f.update({ kind: "finished", eventId: "f1", status: "completed", failure: null, usage: null }, "active");
  assert.equal(f.snapshot().runs.find((run) => run.id === "c")?.state, "starting");
  assert.deepEqual(f.queued(), ["b", "a"]);
});

test("a message that has started, or whose neighbour has left the queue, cannot be moved", (t) => {
  const f = queueOf(t);
  assert.throws(() => f.move("active", "a"), /still waiting/);
  assert.throws(() => f.move("b", "active"), /queue changed/);
  assert.deepEqual(f.queued(), ["a", "b", "c"]);
});

test("a message promoted to run next keeps its place", (t) => {
  const f = queueOf(t);
  f.command({ kind: "force-steer-queued", commandId: "promote", conversationId: "conversation", runId: "b" });
  assert.throws(() => f.move("b", null), /still waiting/);
  f.move("c", "a");
  f.update({ kind: "finished", eventId: "f1", status: "interrupted", failure: null, usage: null }, "active");
  assert.equal(f.snapshot().runs.find((run) => run.id === "b")?.state, "starting");
});

test("open views follow moves, and an edited message keeps its place", (t) => {
  const f = queueOf(t);
  const before = f.snapshot();
  let view: ConversationView = { header: { schemaVersion: 1, cursor: before.cursor, conversation: before.conversation,
    activeRuns: [], queuedRuns: before.runs.filter((run) => run.state === "queued"), pendingRequests: [], backgroundTasks: [] },
    items: [], nextBefore: null, runHistory: { runs: before.runs, nextBefore: null } };
  const stop = f.engine.subscribe({ conversationId: "conversation", after: before.cursor,
    onEvent: (event: ConversationEvent) => { view = applyConversationEvent(view, event); }, onError: (error: Error) => { throw error; } });
  f.move("c", "a");
  f.command({ kind: "edit-queued", commandId: "edit", conversationId: "conversation", runId: "c", instruction: "Changed" });
  stop();
  assert.deepEqual(view.header.queuedRuns.map((run) => run.id), ["c", "a", "b"]);
  assert.equal(view.header.queuedRuns[0].instruction, "Changed");
});
