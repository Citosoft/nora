import assert from "node:assert/strict";
import test from "node:test";
import {
  EMPTY_TAB_NAVIGATION_HISTORY,
  popClosedTab,
  pushClosedTab,
  recordTabVisit,
  stepTabHistoryBack,
  stepTabHistoryForward
} from "@/components/app/logic/tabNavigationHistory";

test("tab navigation history steps back and forward while skipping closed tabs", () => {
  let state = EMPTY_TAB_NAVIGATION_HISTORY;
  state = recordTabVisit(state, "t1");
  state = recordTabVisit(state, "t2");
  state = recordTabVisit(state, "t2"); // duplicate ignored
  state = recordTabVisit(state, "t3");

  const live = new Set(["t1", "t3"]); // t2 was closed
  const back1 = stepTabHistoryBack(state, live);
  assert.equal(back1.targetId, "t1");
  assert.equal(back1.state.index, 0);

  const back2 = stepTabHistoryBack(back1.state, live);
  assert.equal(back2.targetId, null);

  const fwd1 = stepTabHistoryForward(back1.state, live);
  assert.equal(fwd1.targetId, "t3");
  assert.equal(fwd1.state.index, 2);

  // Visiting a new tab from the middle clears forward history
  const midBack = stepTabHistoryBack(state, new Set(["t1", "t2", "t3"]));
  const branched = recordTabVisit(midBack.state, "t4");
  assert.deepEqual(branched.entries, ["t1", "t2", "t4"]);
  assert.equal(branched.index, 2);
});

test("closed tab stack deduplicates and pops LIFO", () => {
  let stack = pushClosedTab([], { kind: "file", id: "a.ts", label: "a.ts", path: "a.ts" });
  stack = pushClosedTab(stack, { kind: "native-thread", id: "c1", label: "Fix bug", conversationId: "c1" });
  stack = pushClosedTab(stack, { kind: "file", id: "a.ts", label: "a.ts", path: "a.ts" });
  assert.equal(stack.length, 2);

  const first = popClosedTab(stack);
  assert.equal(first.record?.id, "a.ts");
  const second = popClosedTab(first.stack);
  assert.equal(second.record?.id, "c1");
  const third = popClosedTab(second.stack);
  assert.equal(third.record, null);
});
