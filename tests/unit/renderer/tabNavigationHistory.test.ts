import assert from "node:assert/strict";
import test from "node:test";
import {
  EMPTY_TAB_NAVIGATION_HISTORY,
  popClosedTab,
  pushClosedTab,
  recordTabVisit,
  currentVisit,
  stepTabHistory
} from "@/components/app/logic/tabNavigationHistory";
import type { NavigationView, NavigationVisit, TabsByMode } from "@/components/app/types/tabNavigationHistory.types";

const note = { id: "file:note.md", kind: "file", path: "note.md", name: "note.md", status: "idle" } as const;
const tabs: TabsByMode = {
  threads: [{ id: "t1", kind: "thread", name: "Thread", status: "idle", participants: null }],
  files: [note], documents: [note], bots: [], tasks: [], terminals: [], browser: [], issues: [], "merge-requests": []
};
const tools = ["files", "documents", "library", "tasks"] as const;
const thread = { mode: "threads", id: "t1" } as const;
const file = { mode: "files", id: note.id } as const;
const home = { mode: "home", id: null } as const;

function history(...entries: NavigationVisit[]) {
  return entries.reduce(recordTabVisit, EMPTY_TAB_NAVIGATION_HISTORY);
}

test("Back and Forward cross tab modes and skip closed tabs and consecutive duplicates", () => {
  const state = history(thread, { mode: "threads", id: "closed" }, file, file);
  assert.equal(state.entries.length, 3);
  const back = stepTabHistory(state, -1, tabs, tools);
  assert.ok(back);
  assert.equal(back.index, 0);
  assert.equal(stepTabHistory(back, -1, tabs, tools), null);
  assert.equal(recordTabVisit(back, thread), back);
  assert.deepEqual(stepTabHistory(back, 1, tabs, tools), state);
  assert.deepEqual(recordTabVisit(back, home).entries, [thread, home]);
});

test("Back distinguishes the same open file in different tools and skips unavailable tools", () => {
  const document = { mode: "documents", id: note.id } as const;
  const state = history(thread, document, file);
  assert.equal(stepTabHistory(state, -1, tabs, tools)?.index, 1);
  assert.equal(stepTabHistory(state, -1, tabs, ["files"])?.index, 0);
});

test("Back skips a closed tab followed by the same selection and unreachable empty views", () => {
  const state = history({ mode: "tool", id: "files" }, thread, { mode: "threads", id: "closed" }, thread);
  assert.equal(stepTabHistory(state, -1, tabs, tools), null);
});

test("Home, sidebar pages and tools without tabs record the visible destination", () => {
  const view: NavigationView = {
    globalHome: false, routeTool: null, activeMode: null, activeTabId: null, obsidianPath: undefined,
    preferences: { sidebarMode: "inbox", inboxView: "updates", activeAppId: null, botsHome: "bots" }
  };
  const documents = { ...view, routeTool: "documents", activeMode: "documents", activeTabId: note.id } as const;
  assert.deepEqual(currentVisit(documents), { mode: "documents", id: note.id });
  assert.deepEqual(currentVisit({ ...documents, obsidianPath: "Vault.md" }), { mode: "obsidian", id: "Vault.md" });
  const inbox = currentVisit(view);
  assert.deepEqual(inbox, { mode: "inbox", id: "updates" });
  const library = currentVisit({ ...view, routeTool: "library" });
  assert.deepEqual(library, { mode: "tool", id: "library" });
  assert.deepEqual(currentVisit({ ...view, globalHome: true, activeMode: "threads", activeTabId: "t1" }), home);
  const state = history(thread, inbox, library, home);
  assert.equal(stepTabHistory(state, -1, tabs, tools)?.index, 2);
  assert.equal(stepTabHistory(state, -1, tabs, [])?.index, 1);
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
