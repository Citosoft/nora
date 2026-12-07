import assert from "node:assert/strict";
import test from "node:test";
import { createSidebarUndoStack } from "@/components/app/logic/sidebarUndoStack";

test("sidebar undo stack replays LIFO, ignores re-entrant records during undo, and expires old entries", async () => {
  let time = 1_000;
  const stack = createSidebarUndoStack(() => time, 10_000);
  const calls: string[] = [];

  stack.record({
    kind: "pin",
    label: "Pinned A",
    undo: () => {
      calls.push("unpin-A");
      // Re-entrant record triggered by the undo itself must be ignored
      stack.record({ kind: "pin", label: "Unpinned A", undo: () => { calls.push("should-not-run"); } });
    }
  });
  time += 2_000;
  stack.record({
    kind: "settle",
    label: "Settled B",
    undo: async () => { calls.push("reopen-B"); }
  });

  const first = await stack.undoLatest();
  assert.equal(first?.label, "Settled B");
  assert.deepEqual(calls, ["reopen-B"]);

  const second = await stack.undoLatest();
  assert.equal(second?.label, "Pinned A");
  assert.deepEqual(calls, ["reopen-B", "unpin-A"]);

  // Stack should now be empty (re-entrant record was ignored)
  assert.equal(await stack.undoLatest(), null);

  // Expired entries are pruned
  stack.record({ kind: "pin", label: "Old", undo: () => { calls.push("expired"); } });
  time += 15_000;
  assert.equal(await stack.undoLatest(), null);
  assert.deepEqual(calls, ["reopen-B", "unpin-A"]);
});
