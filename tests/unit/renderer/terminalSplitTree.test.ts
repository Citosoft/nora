import assert from "node:assert/strict";
import test from "node:test";
import {
  closeTerminalPane,
  containsTerminalPane,
  createTerminalLeaf,
  listTerminalPaneIds,
  pruneTerminalSplitTree,
  splitTerminalPane
} from "@/components/app/logic/terminalSplitTree";

test("terminal split tree splits horizontally and vertically, closes panes, and prunes dead terminals", () => {
  const leaf = createTerminalLeaf("t1");
  const hSplit = splitTerminalPane(leaf, "t1", "t2", "horizontal", "s1");
  assert.equal(hSplit.kind, "split");
  assert.deepEqual(listTerminalPaneIds(hSplit), ["t1", "t2"]);

  const nested = splitTerminalPane(hSplit, "t2", "t3", "vertical", "s2");
  assert.deepEqual(listTerminalPaneIds(nested), ["t1", "t2", "t3"]);
  assert.equal(containsTerminalPane(nested, "t3"), true);

  const afterClose = closeTerminalPane(nested, "t2");
  assert.ok(afterClose);
  assert.deepEqual(listTerminalPaneIds(afterClose), ["t1", "t3"]);
  assert.equal(afterClose.kind, "split");

  const pruned = pruneTerminalSplitTree(afterClose, new Set(["t3"]));
  assert.deepEqual(pruned, { kind: "leaf", terminalId: "t3" });

  assert.equal(closeTerminalPane(pruned!, "t3"), null);
});
