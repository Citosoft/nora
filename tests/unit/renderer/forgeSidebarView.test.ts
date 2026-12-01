import assert from "node:assert/strict";
import { test } from "node:test";
import type { ForgeWorkItemSummary } from "@shared/appTypes";
import {
  availableForgeSidebarGroupings,
  collectForgeSidebarAuthors,
  filterAndSortForgeSidebarItems,
  groupForgeSidebarItems
} from "@/components/app/logic/forge-items/sidebarView";

const NOW = Date.parse("2026-11-30T12:00:00Z");
const DAY = 24 * 60 * 60 * 1000;

function makeItem(overrides: Partial<ForgeWorkItemSummary> & { id: string; number: number; title: string }): ForgeWorkItemSummary {
  return {
    state: "open",
    author: "Ada",
    updatedAt: new Date(NOW - DAY).toISOString(),
    webUrl: `https://github.com/org/repo/issues/${overrides.number}`,
    draft: false,
    sourceBranch: null,
    targetBranch: "main",
    sourceRepository: "org/repo",
    ...overrides
  };
}

test("filterAndSortForgeSidebarItems filters issues by recency, triage age, author, and search query", () => {
  const recent = makeItem({ id: "1", number: 10, title: "Crash on startup", author: "Ada", updatedAt: new Date(NOW - 2 * DAY).toISOString() });
  const mid = makeItem({ id: "2", number: 11, title: "Dark mode spacing", author: "Grace", updatedAt: new Date(NOW - 15 * DAY).toISOString() });
  const stale = makeItem({ id: "3", number: 12, title: "Old crash report", author: "Ada", updatedAt: new Date(NOW - 45 * DAY).toISOString() });
  const all = [recent, mid, stale];

  assert.deepEqual(
    filterAndSortForgeSidebarItems(all, "issue", "", { filter: "recent", author: null, grouping: "none", sort: "updated" }, NOW).map((i) => i.id),
    ["1"]
  );
  assert.deepEqual(
    filterAndSortForgeSidebarItems(all, "issue", "", { filter: "stale", author: null, grouping: "none", sort: "updated" }, NOW).map((i) => i.id),
    ["3"]
  );
  assert.deepEqual(
    filterAndSortForgeSidebarItems(all, "issue", "", { filter: "all", author: "Ada", grouping: "none", sort: "newest" }, NOW).map((i) => i.id),
    ["3", "1"]
  );
  assert.deepEqual(
    filterAndSortForgeSidebarItems(all, "issue", "crash", { filter: "all", author: "Ada", grouping: "none", sort: "title" }, NOW).map((i) => i.id),
    ["1", "3"]
  );
});

test("groupForgeSidebarItems groups issues by activity, author, and month and exposes kind-appropriate groupings", () => {
  const recent = makeItem({ id: "1", number: 10, title: "Fresh", author: "Ada", updatedAt: new Date(NOW - 2 * DAY).toISOString() });
  const mid = makeItem({ id: "2", number: 11, title: "Mid", author: "Grace", updatedAt: new Date(NOW - 15 * DAY).toISOString() });
  const stale = makeItem({ id: "3", number: 12, title: "Old", author: "Ada", updatedAt: new Date(NOW - 45 * DAY).toISOString() });

  assert.deepEqual(
    availableForgeSidebarGroupings("issue").map((g) => g.id),
    ["none", "activity", "author", "month"]
  );
  assert.deepEqual(
    availableForgeSidebarGroupings("pull_request").map((g) => g.id),
    ["none", "status", "activity", "target-branch", "author", "month"]
  );

  assert.deepEqual(
    groupForgeSidebarItems([recent, mid, stale], "issue", "activity", NOW).map((g) => [g.id, g.items.map((i) => i.id)]),
    [["recent", ["1"]], ["month", ["2"]], ["stale", ["3"]]]
  );
  assert.deepEqual(
    groupForgeSidebarItems([recent, mid, stale], "issue", "author", NOW).map((g) => [g.label, g.items.map((i) => i.id)]),
    [["Ada", ["1", "3"]], ["Grace", ["2"]]]
  );
  assert.equal(groupForgeSidebarItems([recent, mid, stale], "issue", "month", NOW).length, 2);
  assert.deepEqual(
    collectForgeSidebarAuthors([recent, mid, stale]),
    [{ author: "Ada", count: 2 }, { author: "Grace", count: 1 }]
  );
});
