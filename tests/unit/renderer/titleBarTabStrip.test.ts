import assert from "node:assert/strict";
import test from "node:test";
import {
  buildBrowserModeTabs,
  buildDocumentModeTabs,
  buildFilesModeTabs,
  buildForgeItemModeTabs,
  buildTaskModeTabs,
  buildTerminalModeTabs,
  filterSessionTabsForMode,
  getAvailableTitleBarTabModes,
  getRemainingNeighborTab,
  isBotChatSessionTab,
  recordTabModeRecency,
  resolveMostRecentTabForMode,
  resolveNaturalTabStripMode,
  resolveSessionTabStripMode,
  resolveTitleBarTabModeTarget
} from "@/components/app/logic/titleBarTabStrip";
import { getForgeViewerTabTool, matchesForgeItemModeKind } from "@/components/app/logic/forgeViewerTabs";
import { getDiffWorkspaceSessionTabId, getFileWorkspaceSessionTabId } from "@/components/app/logic/workspaceSessionTabs";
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
      { id: "t1", kind: "terminal", name: "Dev server", status: "running", isBusy: true, detectedAgent: null },
      { id: "t2", kind: "terminal", name: "Shell", status: "stopped", isBusy: false, detectedAgent: null }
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

test("buildFilesModeTabs lists open files in order, marks dirty writable files, and ends with the open diff", () => {
  const tabs = buildFilesModeTabs(
    [makeTextFileTab("p1", "src/app.ts", "changed", "saved"), makeTextFileTab("p1", ".nora/notes/idea.md", "same", "same")],
    "__all_changes__",
    3
  );
  assert.deepEqual(tabs.map((tab) => [tab.id, tab.name, tab.status]), [
    [getFileWorkspaceSessionTabId("src/app.ts"), "app.ts", "starting"],
    [getFileWorkspaceSessionTabId(".nora/notes/idea.md"), "idea.md", "idle"],
    [getDiffWorkspaceSessionTabId("__all_changes__"), "Diff: All Changes (3)", "idle"]
  ]);
  assert.deepEqual(buildFilesModeTabs([], null), []);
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
  assert.equal(resolveNaturalTabStripMode({ hasActiveWorkspace: true, obscured: false, routeTool: "files", sidebarMode: "bots", hasActiveSessionItem: false }), "files");
  assert.equal(resolveNaturalTabStripMode({ hasActiveWorkspace: true, obscured: false, routeTool: "documents", sidebarMode: "threads", hasActiveSessionItem: false }), "documents");
  assert.equal(resolveNaturalTabStripMode({ hasActiveWorkspace: true, obscured: false, routeTool: "issues", sidebarMode: "threads", hasActiveSessionItem: false }), "issues");
  assert.equal(resolveNaturalTabStripMode({ hasActiveWorkspace: true, obscured: false, routeTool: "merge-requests", sidebarMode: "threads", hasActiveSessionItem: false }), "merge-requests");
  assert.equal(resolveNaturalTabStripMode({ hasActiveWorkspace: true, obscured: false, routeTool: "tasks", sidebarMode: "threads", hasActiveSessionItem: true }), "tasks");
  assert.equal(resolveNaturalTabStripMode({ hasActiveWorkspace: true, obscured: false, routeTool: "workflows", sidebarMode: "threads", hasActiveSessionItem: true }), null);
  assert.equal(resolveNaturalTabStripMode({ hasActiveWorkspace: true, obscured: true, routeTool: null, sidebarMode: "threads", hasActiveSessionItem: true }), null);
  assert.equal(resolveNaturalTabStripMode({ hasActiveWorkspace: true, obscured: false, routeTool: null, sidebarMode: "bots", hasActiveSessionItem: false }), "bots");
  assert.equal(resolveNaturalTabStripMode({ hasActiveWorkspace: true, obscured: false, routeTool: null, sidebarMode: "threads", hasActiveSessionItem: false }), "threads");
});

test("getAvailableTitleBarTabModes keeps threads and bots and filters tool modes by available workspace tools", () => {
  assert.deepEqual(
    getAvailableTitleBarTabModes(["worktrees", "merge-requests", "issues", "files", "documents", "library", "tasks", "terminals", "browser", "workflows"]),
    ["threads", "bots", "terminals", "browser", "files", "documents", "tasks", "issues", "merge-requests"]
  );
  assert.deepEqual(
    getAvailableTitleBarTabModes(["documents", "library", "tasks", "terminals", "browser", "workflows"]),
    ["threads", "bots", "terminals", "browser", "documents", "tasks"]
  );
});

test("resolveTitleBarTabModeTarget maps each tab mode to its sidebar view or workspace tool", () => {
  assert.deepEqual(resolveTitleBarTabModeTarget("threads"), { kind: "sidebar-mode", sidebarMode: "threads" });
  assert.deepEqual(resolveTitleBarTabModeTarget("bots"), { kind: "sidebar-mode", sidebarMode: "bots" });
  assert.deepEqual(resolveTitleBarTabModeTarget("terminals"), { kind: "workspace-tool", tool: "terminals" });
  assert.deepEqual(resolveTitleBarTabModeTarget("browser"), { kind: "workspace-tool", tool: "browser" });
  assert.deepEqual(resolveTitleBarTabModeTarget("files"), { kind: "workspace-tool", tool: "files" });
  assert.deepEqual(resolveTitleBarTabModeTarget("documents"), { kind: "workspace-tool", tool: "documents" });
  assert.deepEqual(resolveTitleBarTabModeTarget("tasks"), { kind: "workspace-tool", tool: "tasks" });
  assert.deepEqual(resolveTitleBarTabModeTarget("issues"), { kind: "workspace-tool", tool: "issues" });
  assert.deepEqual(resolveTitleBarTabModeTarget("merge-requests"), { kind: "workspace-tool", tool: "merge-requests" });
});

test("recordTabModeRecency maintains deduplicated MRU order per mode without unnecessary churn", () => {
  const initial = {};
  const first = recordTabModeRecency(initial, "terminals", "t1");
  assert.deepEqual(first, { terminals: ["t1"] });
  assert.equal(recordTabModeRecency(first, "terminals", "t1"), first);

  const second = recordTabModeRecency(first, "terminals", "t2");
  const third = recordTabModeRecency(second, "terminals", "t3");
  const revisited = recordTabModeRecency(third, "terminals", "t1");
  assert.deepEqual(revisited, { terminals: ["t1", "t3", "t2"] });

  const capped = recordTabModeRecency(revisited, "terminals", "t4", 2);
  assert.deepEqual(capped, { terminals: ["t4", "t1"] });

  const withOtherMode = recordTabModeRecency(capped, "issues", "i7");
  assert.deepEqual(withOtherMode, { terminals: ["t4", "t1"], issues: ["i7"] });
});

test("resolveMostRecentTabForMode prefers MRU history, falls back through closed tabs, then preferred tab, then last tab", () => {
  const tabs: WorkspaceSessionTab[] = [
    { id: getFileWorkspaceSessionTabId(".nora/tasks/a.md"), kind: "file", path: ".nora/tasks/a.md", name: "Task A", status: "idle" },
    { id: getFileWorkspaceSessionTabId(".nora/tasks/b.md"), kind: "file", path: ".nora/tasks/b.md", name: "Task B", status: "idle" },
    { id: getFileWorkspaceSessionTabId(".nora/tasks/c.md"), kind: "file", path: ".nora/tasks/c.md", name: "Task C", status: "idle" }
  ];

  // Picks the most recent open tab from MRU history.
  assert.equal(
    resolveMostRecentTabForMode(tabs, [getFileWorkspaceSessionTabId(".nora/tasks/a.md")], getFileWorkspaceSessionTabId(".nora/tasks/b.md"))?.id,
    getFileWorkspaceSessionTabId(".nora/tasks/a.md")
  );
  // Skips closed tabs in MRU history to pick the next most recent open tab.
  assert.equal(
    resolveMostRecentTabForMode(tabs, [getFileWorkspaceSessionTabId(".nora/tasks/closed.md"), getFileWorkspaceSessionTabId(".nora/tasks/b.md")], null)?.id,
    getFileWorkspaceSessionTabId(".nora/tasks/b.md")
  );
  // Falls back to preferredTabId when MRU history has no open matches.
  assert.equal(
    resolveMostRecentTabForMode(tabs, [getFileWorkspaceSessionTabId(".nora/tasks/closed.md")], getFileWorkspaceSessionTabId(".nora/tasks/a.md"))?.id,
    getFileWorkspaceSessionTabId(".nora/tasks/a.md")
  );
  // Falls back to the last (most recently opened) tab when neither MRU nor preferred matches.
  assert.equal(
    resolveMostRecentTabForMode(tabs, undefined, null)?.id,
    getFileWorkspaceSessionTabId(".nora/tasks/c.md")
  );
  // Returns null when the mode has no open tabs.
  assert.equal(resolveMostRecentTabForMode([], [getFileWorkspaceSessionTabId(".nora/tasks/a.md")], null), null);
});

test("buildForgeItemModeTabs scopes issue, pull request, and CI workflow run tabs to the active project and mode", () => {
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
    { id: "pr1", kind: "forge", forgeKind: "pull_request", name: "#4 Add tabs", status: "running" },
    { id: "run1", kind: "forge", forgeKind: "workflow_run", name: "CI", status: "running" }
  ]);
  assert.equal(getForgeViewerTabTool("issue"), "issues");
  assert.equal(getForgeViewerTabTool("pull_request"), "merge-requests");
  assert.equal(getForgeViewerTabTool("workflow_run"), "merge-requests");
  assert.equal(matchesForgeItemModeKind("workflow_run", "pull_request"), true);
  assert.equal(matchesForgeItemModeKind("workflow_run", "issue"), false);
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
