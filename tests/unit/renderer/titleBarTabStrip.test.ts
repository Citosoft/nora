import assert from "node:assert/strict";
import test from "node:test";
import {
  buildBrowserModeTabs,
  buildDocumentModeTabs,
  buildForgeItemModeTabs,
  buildTaskModeTabs,
  buildTerminalModeTabs,
  filterSessionTabsForMode,
  getRemainingNeighborTab,
  isBotChatSessionTab,
  resolveNaturalTabStripMode,
  resolveSessionTabStripMode,
  toggleTabStripOverrideMode
} from "@/components/app/logic/titleBarTabStrip";
import { getFileWorkspaceSessionTabId } from "@/components/app/logic/workspaceSessionTabs";
import type { BrowserTabState, FileEditorTab, ForgeViewerTabState } from "@/components/app/types";
import type { WorkspaceSessionTab } from "@/components/app/types/workflow.types";

function makeTextFileTab(projectId: string, path: string, content: string, savedContent: string): FileEditorTab {
  return {
    projectId,
    path,
    rootPath: "/repo",
    kind: "text",
    content,
    savedContent,
    imageDataUrl: null,
    imageMimeType: null,
    isLoading: false,
    isSaving: false,
    errorMessage: null
  };
}

test("resolveSessionTabStripMode hides session tabs whenever another tool or overlay covers the center", () => {
  assert.equal(resolveSessionTabStripMode({ paneActive: false, sidebarMode: "threads", hasActiveSessionItem: true }), null);
  assert.equal(resolveSessionTabStripMode({ paneActive: false, sidebarMode: "bots", hasActiveSessionItem: true }), null);
});

test("resolveSessionTabStripMode separates Threads mode and Bots mode and hides tabs on other homes", () => {
  assert.equal(resolveSessionTabStripMode({ paneActive: true, sidebarMode: "threads", hasActiveSessionItem: false }), "threads");
  assert.equal(resolveSessionTabStripMode({ paneActive: true, sidebarMode: "threads", hasActiveSessionItem: true }), "threads");
  assert.equal(resolveSessionTabStripMode({ paneActive: true, sidebarMode: "bots", hasActiveSessionItem: false }), "bots");
  assert.equal(resolveSessionTabStripMode({ paneActive: true, sidebarMode: "bots", hasActiveSessionItem: true, activeIsBotChat: true }), "bots");
  assert.equal(resolveSessionTabStripMode({ paneActive: true, sidebarMode: "inbox", hasActiveSessionItem: true, activeIsBotChat: false }), "threads");
  assert.equal(resolveSessionTabStripMode({ paneActive: true, sidebarMode: "inbox", hasActiveSessionItem: true, activeIsBotChat: true }), null);
  assert.equal(resolveSessionTabStripMode({ paneActive: true, sidebarMode: "apps", hasActiveSessionItem: true, activeIsBotChat: false }), "threads");
  for (const sidebarMode of ["inbox", "apps", "mobile"] as const) {
    assert.equal(resolveSessionTabStripMode({ paneActive: true, sidebarMode, hasActiveSessionItem: false }), null);
  }
});

test("filterSessionTabsForMode shows bot chat tabs only in Bots view and excludes them from Threads view", () => {
  const regularThread: WorkspaceSessionTab = {
    id: "thread-1",
    kind: "thread",
    name: "Refactor router",
    status: "idle",
    participants: null,
    isBotChat: false
  };
  const directBotChat: WorkspaceSessionTab = {
    id: "bot-dm",
    kind: "thread",
    name: "Nora",
    status: "idle",
    participants: { kind: "direct", bot: { botId: "nora", name: "Nora", role: "Assistant", avatar: { seed: 1 } } },
    isBotChat: true
  };
  const removedBotDraft: WorkspaceSessionTab = {
    id: "bot-draft",
    kind: "thread",
    name: "Draft chat",
    status: "idle",
    participants: null,
    isBotChat: true
  };
  const fileTab: WorkspaceSessionTab = {
    id: getFileWorkspaceSessionTabId("src/app.ts"),
    kind: "file",
    path: "src/app.ts",
    name: "app.ts",
    status: "idle"
  };

  const all = [regularThread, directBotChat, removedBotDraft, fileTab];
  assert.equal(isBotChatSessionTab(regularThread), false);
  assert.equal(isBotChatSessionTab(directBotChat), true);
  assert.equal(isBotChatSessionTab(removedBotDraft), true);
  assert.equal(isBotChatSessionTab(fileTab), false);

  assert.deepEqual(filterSessionTabsForMode(all, "bots"), [directBotChat, removedBotDraft]);
  assert.deepEqual(filterSessionTabsForMode(all, "threads"), [regularThread, fileTab]);
  assert.deepEqual(filterSessionTabsForMode(all, null), []);
});

test("buildBrowserModeTabs scopes tabs to the active project and keeps favicon and status", () => {
  const browserTabs: BrowserTabState[] = [
    { id: "b1", projectId: "p1", title: "Localhost", history: ["http://localhost:3000"], historyIndex: 0, status: "running", faviconUrl: "http://localhost:3000/favicon.ico" },
    { id: "b2", projectId: "p2", title: "Other", history: ["https://example.com"], historyIndex: 0, status: "starting", faviconUrl: null }
  ];

  assert.deepEqual(buildBrowserModeTabs(browserTabs, "p1"), [
    { id: "b1", kind: "browser", name: "Localhost", status: "running", faviconUrl: "http://localhost:3000/favicon.ico" }
  ]);
});

test("buildTerminalModeTabs preserves terminal names, statuses, and busy state", () => {
  assert.deepEqual(
    buildTerminalModeTabs([
      { id: "t1", name: "Dev server", status: "running", isBusy: true },
      { id: "t2", name: "Shell", status: "stopped", isBusy: false }
    ]),
    [
      { id: "t1", kind: "terminal", name: "Dev server", status: "running", isBusy: true },
      { id: "t2", kind: "terminal", name: "Shell", status: "stopped", isBusy: false }
    ]
  );
});

test("buildDocumentModeTabs includes only workspace notes and specs and marks dirty writable docs", () => {
  const fileTabs: FileEditorTab[] = [
    makeTextFileTab("p1", ".nora/notes/design.md", "edited", "original"),
    makeTextFileTab("p1", ".nora/specs/auth.md", "same", "same"),
    makeTextFileTab("p1", "src/index.ts", "x", "x"),
    makeTextFileTab("p2", ".nora/notes/other.md", "x", "x")
  ];

  assert.deepEqual(buildDocumentModeTabs(fileTabs, "p1"), [
    { id: getFileWorkspaceSessionTabId(".nora/notes/design.md"), kind: "file", path: ".nora/notes/design.md", name: "design.md", status: "starting" },
    { id: getFileWorkspaceSessionTabId(".nora/specs/auth.md"), kind: "file", path: ".nora/specs/auth.md", name: "auth.md", status: "idle" }
  ]);
});

test("getRemainingNeighborTab picks the nearest surviving neighbor when closing active tabs", () => {
  const tabs: WorkspaceSessionTab[] = [
    { id: "a", kind: "browser", name: "A", status: "running", faviconUrl: null },
    { id: "b", kind: "browser", name: "B", status: "running", faviconUrl: null },
    { id: "c", kind: "browser", name: "C", status: "running", faviconUrl: null },
    { id: "d", kind: "browser", name: "D", status: "running", faviconUrl: null }
  ];

  assert.equal(getRemainingNeighborTab(tabs, new Set(["c"]), "b"), null);
  assert.equal(getRemainingNeighborTab(tabs, new Set(["b"]), "b")?.id, "c");
  assert.equal(getRemainingNeighborTab(tabs, new Set(["b", "c"]), "b")?.id, "d");
  assert.equal(getRemainingNeighborTab(tabs, new Set(["c", "d"]), "d")?.id, "b");
  assert.equal(getRemainingNeighborTab(tabs, new Set(["a", "b", "c", "d"]), "a"), null);
});

test("resolveNaturalTabStripMode maps workspace tools and sidebar views to their tab strip mode", () => {
  assert.equal(resolveNaturalTabStripMode({ hasActiveWorkspace: false, obscured: false, routeTool: null, sidebarMode: "threads", hasActiveSessionItem: false }), null);
  assert.equal(resolveNaturalTabStripMode({ hasActiveWorkspace: true, obscured: false, routeTool: "browser", sidebarMode: "threads", hasActiveSessionItem: false }), "browser");
  assert.equal(resolveNaturalTabStripMode({ hasActiveWorkspace: true, obscured: false, routeTool: "terminals", sidebarMode: "threads", hasActiveSessionItem: false }), "terminals");
  assert.equal(resolveNaturalTabStripMode({ hasActiveWorkspace: true, obscured: false, routeTool: "documents", sidebarMode: "threads", hasActiveSessionItem: false }), "documents");
  assert.equal(resolveNaturalTabStripMode({ hasActiveWorkspace: true, obscured: false, routeTool: "issues", sidebarMode: "threads", hasActiveSessionItem: false }), "issues");
  assert.equal(resolveNaturalTabStripMode({ hasActiveWorkspace: true, obscured: false, routeTool: "merge-requests", sidebarMode: "threads", hasActiveSessionItem: false }), "merge-requests");
  assert.equal(resolveNaturalTabStripMode({ hasActiveWorkspace: true, obscured: false, routeTool: "tasks", sidebarMode: "threads", hasActiveSessionItem: true }), "tasks");
  assert.equal(resolveNaturalTabStripMode({ hasActiveWorkspace: true, obscured: false, routeTool: "workflows", sidebarMode: "threads", hasActiveSessionItem: true }), null);
  assert.equal(resolveNaturalTabStripMode({ hasActiveWorkspace: true, obscured: true, routeTool: null, sidebarMode: "threads", hasActiveSessionItem: true }), null);
  assert.equal(resolveNaturalTabStripMode({ hasActiveWorkspace: true, obscured: false, routeTool: null, sidebarMode: "bots", hasActiveSessionItem: false }), "bots");
  assert.equal(resolveNaturalTabStripMode({ hasActiveWorkspace: true, obscured: false, routeTool: null, sidebarMode: "threads", hasActiveSessionItem: false }), "threads");
});

test("toggleTabStripOverrideMode lets users preview another mode and return to natural or collapsed state", () => {
  assert.equal(toggleTabStripOverrideMode("threads", null, "browser"), "browser");
  assert.equal(toggleTabStripOverrideMode("threads", "browser", "terminals"), "terminals");
  assert.equal(toggleTabStripOverrideMode("threads", "browser", "threads"), null);
  assert.equal(toggleTabStripOverrideMode(null, null, "terminals"), "terminals");
  assert.equal(toggleTabStripOverrideMode(null, "terminals", "terminals"), null);
});

test("buildForgeItemModeTabs scopes issue and pull request tabs to the active project and kind", () => {
  const forgeTabs: ForgeViewerTabState[] = [
    { id: "i1", projectId: "p1", kind: "issue", number: 12, title: "#12 Fix crash", forgeRepoHostOverride: null, forgeRepoFullNameOverride: null },
    { id: "pr1", projectId: "p1", kind: "pull_request", number: 4, title: "#4 Add tabs", forgeRepoHostOverride: null, forgeRepoFullNameOverride: null },
    { id: "run1", projectId: "p1", kind: "workflow_run", number: 99, title: "CI", forgeRepoHostOverride: null, forgeRepoFullNameOverride: null },
    { id: "i2", projectId: "p2", kind: "issue", number: 7, title: "#7 Other repo", forgeRepoHostOverride: null, forgeRepoFullNameOverride: null }
  ];

  assert.deepEqual(buildForgeItemModeTabs(forgeTabs, "p1", "issue"), [
    { id: "i1", kind: "forge", forgeKind: "issue", name: "#12 Fix crash", status: "running" }
  ]);
  assert.deepEqual(buildForgeItemModeTabs(forgeTabs, "p1", "pull_request"), [
    { id: "pr1", kind: "forge", forgeKind: "pull_request", name: "#4 Add tabs", status: "running" }
  ]);
});

test("buildTaskModeTabs includes only workspace tasks, resolves task titles, and marks dirty tabs", () => {
  const fileTabs: FileEditorTab[] = [
    makeTextFileTab("p1", ".nora/tasks/task-abc.md", "edited", "saved"),
    makeTextFileTab("p1", ".nora/tasks/completed/fix-login.md", "same", "same"),
    makeTextFileTab("p1", ".nora/notes/design.md", "x", "x"),
    makeTextFileTab("p1", "src/index.ts", "x", "x"),
    makeTextFileTab("p2", ".nora/tasks/other.md", "x", "x")
  ];

  assert.deepEqual(
    buildTaskModeTabs(fileTabs, "p1", [
      { path: ".nora/tasks/task-abc.md", title: "Ship Tasks tab strip" }
    ]),
    [
      {
        id: getFileWorkspaceSessionTabId(".nora/tasks/task-abc.md"),
        kind: "file",
        path: ".nora/tasks/task-abc.md",
        name: "Ship Tasks tab strip",
        status: "starting"
      },
      {
        id: getFileWorkspaceSessionTabId(".nora/tasks/completed/fix-login.md"),
        kind: "file",
        path: ".nora/tasks/completed/fix-login.md",
        name: "fix-login.md",
        status: "idle"
      }
    ]
  );
});
