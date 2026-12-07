import assert from "node:assert/strict";
import test from "node:test";
import {
  getActiveTabStripCommands,
  registerActiveTabStripCommands,
  unregisterActiveTabStripCommands
} from "@/components/app/logic/activeTabStripCommands";

test("activeTabStripCommands keeps the latest owner when a previous owner unregisters late", () => {
  const ownerA = Symbol("a");
  const ownerB = Symbol("b");
  const calls: string[] = [];

  registerActiveTabStripCommands(ownerA, {
    focusAdjacent: (dir) => { calls.push(`a:${dir}`); },
    focusByIndex: (index) => { calls.push(`a:jump:${index}`); },
    closeActive: () => { calls.push("a:close"); },
    navigateBack: () => { calls.push("a:back"); },
    navigateForward: () => { calls.push("a:forward"); },
    reopenClosed: () => { calls.push("a:reopen"); }
  });
  registerActiveTabStripCommands(ownerB, {
    focusAdjacent: (dir) => { calls.push(`b:${dir}`); },
    focusByIndex: (index) => { calls.push(`b:jump:${index}`); },
    closeActive: () => { calls.push("b:close"); },
    navigateBack: () => { calls.push("b:back"); },
    navigateForward: () => { calls.push("b:forward"); },
    reopenClosed: () => { calls.push("b:reopen"); }
  });

  // Stale cleanup from ownerA must not clear ownerB.
  unregisterActiveTabStripCommands(ownerA);
  getActiveTabStripCommands()?.focusAdjacent(1);
  getActiveTabStripCommands()?.closeActive();
  assert.deepEqual(calls, ["b:1", "b:close"]);

  unregisterActiveTabStripCommands(ownerB);
  assert.equal(getActiveTabStripCommands(), null);
});
