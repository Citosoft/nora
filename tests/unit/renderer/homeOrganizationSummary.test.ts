import assert from "node:assert/strict";
import test from "node:test";
import { countOrgLibraryItems, formatLibraryBreakdown } from "@/components/app/logic/organizations/homeSummary";

test("countOrgLibraryItems tallies bots, workflows and apps", () => {
  const counts = countOrgLibraryItems([
    { kind: "bot" },
    { kind: "bot" },
    { kind: "workflow" },
    { kind: "app" }
  ]);
  assert.deepEqual(counts, { total: 4, bots: 2, workflows: 1, apps: 1 });
  assert.equal(formatLibraryBreakdown(counts), "2 bots · 1 workflow · 1 app");
});

test("formatLibraryBreakdown omits empty categories and handles singular/plural", () => {
  assert.equal(formatLibraryBreakdown(countOrgLibraryItems([])), "");
  assert.equal(formatLibraryBreakdown(countOrgLibraryItems([{ kind: "bot" }])), "1 bot");
  assert.equal(
    formatLibraryBreakdown(countOrgLibraryItems([{ kind: "workflow" }, { kind: "workflow" }, { kind: "app" }, { kind: "app" }])),
    "2 workflows · 2 apps"
  );
});
