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
    focusAdjacent: (dir) => calls.push(`a:${dir}`),
    closeActive: () => calls.push("a:close")
  });
  registerActiveTabStripCommands(ownerB, {
    focusAdjacent: (dir) => calls.push(`b:${dir}`),
    closeActive: () => calls.push("b:close")
  });

  // Stale cleanup from ownerA must not clear ownerB.
  unregisterActiveTabStripCommands(ownerA);
  getActiveTabStripCommands()?.focusAdjacent(1);
  getActiveTabStripCommands()?.closeActive();
  assert.deepEqual(calls, ["b:1", "b:close"]);

  unregisterActiveTabStripCommands(ownerB);
  assert.equal(getActiveTabStripCommands(), null);
});
