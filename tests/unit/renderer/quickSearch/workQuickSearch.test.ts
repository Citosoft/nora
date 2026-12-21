import { WORK_QUICK_SEARCH_GROUPS } from "@/components/app/constants/workQuickSearchGroups";
import { groupQuickSearchRows, quickSearchResults } from "@/components/app/logic/quick-search/results";
import { buildWorkQuickSearchRows, workQuickSearchLeadingRows } from "@/components/app/logic/quick-search/workQuickSearch";
import type { WorkQuickSearchSource } from "@/components/app/types/quick-search/workQuickSearch.types";
import type { ThreadNavigationRow } from "@/components/app/types/thread-workspace/ports.types";
import assert from "node:assert/strict";
import test from "node:test";

const thread = (id: string, title: string, updatedAt: string, botName?: string) => ({ id, title, updatedAt, bot: botName ? { botId: "b", name: botName, avatar: null } : null, target: { kind: "thread", conversationId: id } }) as unknown as ThreadNavigationRow;
const source: WorkQuickSearchSource = {
  threads: [thread("t1", "Quarterly report", "2026-12-01T00:00:00.000Z"), thread("t2", "Invoice chase", "2026-12-10T00:00:00.000Z", "Finance")],
  bots: [{ id: "finance", name: "Finance", avatar: null }],
  apps: [{ id: "a1", name: "Sales dashboard" }],
  automations: [{ id: "w1", name: "Weekly status report", description: "Compile and send" }],
  notes: [{ projectId: "p", projectName: "Personal", path: "notes/plan.md", title: "Q1 plan" }]
};
const context = { bots: source.bots, definitions: source.automations };

test("buildWorkQuickSearchRows covers every group and lists newest conversations first", () => {
  const rows = buildWorkQuickSearchRows(source);
  assert.deepEqual([...new Set(rows.map((row) => row.group))], ["threads", "bots", "apps", "automations", "documents"]);
  assert.deepEqual(rows.filter((row) => row.group === "threads").map((row) => row.key), ["thread:t2", "thread:t1"]);
  assert.equal(rows.find((row) => row.key === "thread:t2")?.bot?.name, "Finance");
  assert.equal(rows.find((row) => row.key === "thread:t2")?.subtitle, "Finance");
  const settled = buildWorkQuickSearchRows({ ...source, threads: [{ ...thread("t3", "Old chat", "2026-11-01T00:00:00.000Z", "Finance"), settled: true }] });
  assert.equal(settled[0].subtitle, "Finance · Settled");
  assert.deepEqual(rows.find((row) => row.group === "documents")?.pick, { kind: "note", projectId: "p", path: "notes/plan.md" });
});

test("a typed query matches words in any order across groups, and an empty one browses", () => {
  const rows = buildWorkQuickSearchRows(source);
  assert.deepEqual(quickSearchResults(WORK_QUICK_SEARCH_GROUPS, rows, "chase invoice").map((row) => row.key), ["thread:t2"]);
  assert.deepEqual(quickSearchResults(WORK_QUICK_SEARCH_GROUPS, rows, "finance").map((row) => row.key), ["thread:t2", "bot:finance"]);
  assert.equal(quickSearchResults(WORK_QUICK_SEARCH_GROUPS, rows, "").length, rows.length);
});

test("leading rows follow the command bar's reading of the text", () => {
  assert.deepEqual(workQuickSearchLeadingRows("", context), []);
  assert.deepEqual(workQuickSearchLeadingRows("draft a reply", context).map((row) => row.pick), [{ kind: "ask", text: "draft a reply" }]);
  assert.deepEqual(workQuickSearchLeadingRows("@fin", context).map((row) => row.pick), [{ kind: "bot", botId: "finance", text: "" }]);
  assert.deepEqual(workQuickSearchLeadingRows("@Finance chase invoices", context).map((row) => row.pick), [{ kind: "bot", botId: "finance", text: "chase invoices" }]);
  assert.deepEqual(workQuickSearchLeadingRows("/weekly", context).map((row) => row.pick), [{ kind: "automation", definitionId: "w1" }]);
  assert.deepEqual(workQuickSearchLeadingRows("/weekly status report", context).map((row) => row.title), ["Run Weekly status report"]);
});

test("groupQuickSearchRows keeps group order and each row's flat position, so 'Do' rows lead", () => {
  const leading = workQuickSearchLeadingRows("invoice", context);
  const flat = [...leading, ...quickSearchResults(WORK_QUICK_SEARCH_GROUPS, buildWorkQuickSearchRows(source), "invoice")];
  const sections = groupQuickSearchRows(WORK_QUICK_SEARCH_GROUPS, flat);
  assert.deepEqual(sections.map((section) => section.group.id), ["do", "threads"]);
  assert.deepEqual(sections.map((section) => section.entries.map((entry) => entry.flatIndex)), [[0], [1]]);
});
