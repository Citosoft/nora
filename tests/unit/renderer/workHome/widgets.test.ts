import { canPinHomeWidget, MAX_HOME_WIDGETS, toggleHomeWidget, withoutAppWidgets, withoutHomeWidget } from "@/components/app/logic/work-home/widgets";
import { recentDocuments, RECENT_DOCUMENTS_LIMIT } from "@/components/app/logic/work-home/recentDocuments";
import { parseSidebarPreferences } from "@/components/app/logic/workspace-navigation/preferences";
import assert from "node:assert/strict";
import test from "node:test";

const ref = (appId: string, panelId: string) => ({ appId, panelId });

test("toggleHomeWidget pins in order, unpins, and stops at the limit", () => {
  let widgets = toggleHomeWidget([], ref("a", "p1"));
  widgets = toggleHomeWidget(widgets, ref("a", "p2"));
  widgets = toggleHomeWidget(widgets, ref("b", "p1"));
  assert.equal(widgets.length, MAX_HOME_WIDGETS);
  assert.equal(canPinHomeWidget(widgets, ref("c", "p1")), false);
  assert.deepEqual(toggleHomeWidget(widgets, ref("c", "p1")), widgets, "a full list is left alone");
  assert.deepEqual(toggleHomeWidget(widgets, ref("a", "p2")), [ref("a", "p1"), ref("b", "p1")]);
  assert.equal(canPinHomeWidget(widgets, ref("a", "p1")), true, "a pinned panel can always be unpinned");
});

test("withoutAppWidgets and withoutHomeWidget remove only what they name", () => {
  const widgets = [ref("a", "p1"), ref("a", "p2"), ref("b", "p1")];
  assert.deepEqual(withoutAppWidgets(widgets, "a"), [ref("b", "p1")]);
  assert.deepEqual(withoutHomeWidget(widgets, ref("a", "p2")), [ref("a", "p1"), ref("b", "p1")]);
});

test("recentDocuments sorts newest first, puts undated last and caps the list", () => {
  const notes = [{ path: "u.md", title: "Undated", updatedAt: null }, { path: "old.md", title: "Old", updatedAt: "2026-01-01T00:00:00.000Z" },
    ...Array.from({ length: 6 }, (_, index) => ({ path: `n${index}.md`, title: `N${index}`, updatedAt: `2026-12-0${index + 1}T00:00:00.000Z` }))];
  const recent = recentDocuments(notes);
  assert.equal(recent.length, RECENT_DOCUMENTS_LIMIT);
  assert.deepEqual(recent.map((note) => note.path), ["n5.md", "n4.md", "n3.md", "n2.md", "n1.md"]);
  assert.equal(recentDocuments(notes, 20).at(-1)?.path, "u.md");
});

test("saved preferences load without homeWidgets, keep valid ones within the limit and drop bad ones", () => {
  assert.deepEqual(parseSidebarPreferences(JSON.stringify({ sidebarMode: "apps", pinnedWorkspaceIds: [], toolPins: {} })).homeWidgets, []);
  const many = Array.from({ length: 5 }, (_, index) => ref("a", `p${index}`));
  const loaded = parseSidebarPreferences(JSON.stringify({ pinnedWorkspaceIds: [], toolPins: {}, homeWidgets: many }));
  assert.deepEqual(loaded.homeWidgets, many.slice(0, MAX_HOME_WIDGETS));
  const broken = parseSidebarPreferences(JSON.stringify({ pinnedWorkspaceIds: [], toolPins: {}, sidebarMode: "apps", homeWidgets: [{ appId: 3 }] }));
  assert.deepEqual(broken.homeWidgets, []);
  assert.equal(broken.sidebarMode, "apps", "one bad field does not reset the other preferences");
});
