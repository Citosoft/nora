import { DEFAULT_BOT_LIST_VIEW } from "@/components/app/logic/bot-list/view";
import { effectiveExperience } from "@shared/personalization/experience";
import { readPersonalization } from "@shared/personalization/settings";
import assert from "node:assert/strict";
import { test } from "node:test";
import { availableWorkspaceTools, defaultWorkspaceToolPins, reorderWorkspaceToolPins, toggleWorkspaceToolPin, workspaceToolLabels, workspaceToolPins, wouldWorkspaceToolPinMoveChangeOrder } from "@/components/app/logic/workspace-navigation/tools";
import { parseSidebarPreferences } from "@/components/app/logic/workspace-navigation/preferences";
import { filterWorkspaceDocuments, resolveWorkspaceDocumentKindForPath } from "@/components/app/logic/workspace-navigation/documents";
import { resolveWorkspaceSidebarView, resolveWorkspaceToolRoute } from "@/components/app/logic/workspace-navigation/routes";
import { filterBySearchText, formatBrowserTabHost, getSidebarSearchConfig } from "@/components/app/logic/workspace-navigation/toolSidebars";
import { workspaceActivity } from "@/components/app/logic/workspace-navigation/activity";
import type { ProjectSummary } from "@shared/appTypes";
import type { WorkspaceToolId } from "@/components/app/types/workspaceNavigation.types";

const project: ProjectSummary = { id: "a", name: "A", rootPath: "/a", versionControl: "git", gitCommonDir: "/a/.git", baseBranch: "main", framework: null, platform: "darwin", createdAt: "", updatedAt: "", lastOpenedAt: "" };

test("workspace tools expose every tool and restrict worktrees to git projects", () => {
  assert.deepEqual(availableWorkspaceTools(true), ["worktrees", "merge-requests", "issues", "files", "documents", "library", "tasks", "terminals", "browser", "workflows"]);
  assert.deepEqual(availableWorkspaceTools(false), ["files", "documents", "library", "tasks", "terminals", "browser", "workflows"]);
});

const NO_ROLE = defaultWorkspaceToolPins(null);

test("tool pins default to the work role's tools, respect saved order and allow hiding every tool", () => {
  const available = availableWorkspaceTools(true);
  assert.deepEqual(workspaceToolPins(available, undefined, NO_ROLE), ["files", "terminals", "browser", "documents", "library"]);
  assert.deepEqual(workspaceToolPins(available, undefined, defaultWorkspaceToolPins("developer")), ["files", "terminals", "merge-requests", "issues", "browser"]);
  assert.deepEqual(workspaceToolPins(available, undefined, defaultWorkspaceToolPins("writing")), ["documents", "library"]);
  assert.deepEqual(workspaceToolPins(available, [], defaultWorkspaceToolPins("developer")), []);
  assert.deepEqual(workspaceToolPins(available, ["tasks", "browser", "tasks"], defaultWorkspaceToolPins("writing")), ["tasks", "browser"]);
});

test("role defaults drop tools a workspace lacks and name the tools they pin", () => {
  assert.deepEqual(workspaceToolPins(availableWorkspaceTools(false), undefined, defaultWorkspaceToolPins("developer")), ["files", "terminals", "browser"]);
  assert.deepEqual(workspaceToolLabels(defaultWorkspaceToolPins("product")), ["Tasks", "Issues", "Documents", "Workflows"]);
});

test("pinning is reversible and preserves unavailable pins without mutating saved choices", () => {
  const saved = ["worktrees", "documents"] as const;
  assert.deepEqual(workspaceToolPins(availableWorkspaceTools(false), saved, NO_ROLE), ["documents"]);
  const updated = toggleWorkspaceToolPin(saved, "browser");
  assert.deepEqual(updated, ["worktrees", "documents", "browser"]);
  assert.deepEqual(toggleWorkspaceToolPin(updated, "documents"), ["worktrees", "browser"]);
  assert.deepEqual(saved, ["worktrees", "documents"]);
  assert.deepEqual(toggleWorkspaceToolPin(NO_ROLE, "browser"), ["files", "terminals", "documents", "library"]);
});

test("reordering tool pins moves items before or after targets, preserves unavailable pins, and ignores no-ops", () => {
  const original = ["terminals", "merge-requests", "issues", "browser"] as const;
  assert.deepEqual(reorderWorkspaceToolPins(original, "browser", "terminals", "before"), ["browser", "terminals", "merge-requests", "issues"]);
  assert.deepEqual(reorderWorkspaceToolPins(original, "terminals", "browser", "after"), ["merge-requests", "issues", "browser", "terminals"]);
  assert.deepEqual(reorderWorkspaceToolPins(original, "terminals", "issues", "before"), ["merge-requests", "terminals", "issues", "browser"]);
  assert.deepEqual(reorderWorkspaceToolPins(original, "issues", "terminals", "after"), ["terminals", "issues", "merge-requests", "browser"]);
  assert.deepEqual(reorderWorkspaceToolPins(original, "terminals", "merge-requests", "before"), [...original]);
  assert.deepEqual(reorderWorkspaceToolPins(original, "merge-requests", "terminals", "after"), [...original]);
  assert.deepEqual(reorderWorkspaceToolPins(original, "terminals", "terminals", "after"), [...original]);
  assert.deepEqual(reorderWorkspaceToolPins(original, "tasks", "terminals", "before"), [...original]);
  assert.deepEqual(original, ["terminals", "merge-requests", "issues", "browser"]);

  // Preserves hidden git pins while reordering visible non-git pins.
  const nonGitAvailable = availableWorkspaceTools(false);
  const reordered = reorderWorkspaceToolPins(original, "browser", "terminals", "before");
  assert.deepEqual(workspaceToolPins(nonGitAvailable, reordered, NO_ROLE), ["browser", "terminals"]);
  assert.deepEqual(workspaceToolPins(availableWorkspaceTools(true), reordered, NO_ROLE), ["browser", "terminals", "merge-requests", "issues"]);

  // No-op detection matches visible positions.
  const visible = ["terminals", "browser", "documents"] as const;
  assert.equal(wouldWorkspaceToolPinMoveChangeOrder(visible, "terminals", "terminals", "before"), false);
  assert.equal(wouldWorkspaceToolPinMoveChangeOrder(visible, "terminals", "browser", "before"), false);
  assert.equal(wouldWorkspaceToolPinMoveChangeOrder(visible, "browser", "terminals", "after"), false);
  assert.equal(wouldWorkspaceToolPinMoveChangeOrder(visible, "terminals", "browser", "after"), true);
  assert.equal(wouldWorkspaceToolPinMoveChangeOrder(visible, "documents", "terminals", "before"), true);

  // Persisted reordered pins round-trip through preferences.
  const saved = parseSidebarPreferences(JSON.stringify({ pinnedWorkspaceIds: [], toolPins: { a: reordered } }));
  assert.deepEqual(saved.toolPins.a, reordered);
});

test("every available tool can be pinned and persisted independently per workspace", () => {
  const all = availableWorkspaceTools(true);
  const pins = all.reduce<WorkspaceToolId[]>((current, tool) => toggleWorkspaceToolPin(current, tool), []);
  const saved = parseSidebarPreferences(JSON.stringify({ pinnedWorkspaceIds: [], toolPins: { a: pins, b: [] } }));
  assert.deepEqual(workspaceToolPins(all, saved.toolPins.a, NO_ROLE), all);
  assert.deepEqual(workspaceToolPins(all, saved.toolPins.b, NO_ROLE), []);
  assert.deepEqual(parseSidebarPreferences(JSON.stringify(saved)), saved);
});

test("older saved tool pins round-trip without losing workspace preferences", () => {
  const saved = parseSidebarPreferences(JSON.stringify({ pinnedWorkspaceIds: ["a", "closed"], toolPins: { a: ["worktrees", "documents"], b: [] } }));
  assert.deepEqual(saved.toolPins, { a: ["worktrees", "documents"], b: [] });
  assert.deepEqual(saved.pinnedWorkspaceIds, ["a", "closed"]);
  assert.deepEqual(parseSidebarPreferences(JSON.stringify(saved)), saved);
});

test("malformed preferences recover to defaults", () => {
  for (const raw of [null, "{", "null", '{"toolPins": {"a": ["invalid"]}, "pinnedWorkspaceIds": []}']) {
    assert.deepEqual(parseSidebarPreferences(raw), { sidebarMode: "threads", activeAppId: null, homeWidgets: [], botsHome: "bots", inboxView: "all", pinnedWorkspaceIds: [], toolPins: {}, threadGrouping: "none", workThreads: "hidden", botList: DEFAULT_BOT_LIST_VIEW, threadSourceFilter: "all", threadSort: "recent", workspaceAvatarColors: {}, workspaceViews: {}, sidebarRailHoverPreview: true });
  }
});

test("thread grouping migrates existing preferences, persists choices and preserves pins on invalid grouping", () => {
  const legacy = { pinnedWorkspaceIds: ["a"], toolPins: { a: ["documents"] } };
  assert.deepEqual(parseSidebarPreferences(JSON.stringify(legacy)), { ...legacy, sidebarMode: "threads", activeAppId: null, homeWidgets: [], botsHome: "bots", inboxView: "all", threadGrouping: "none", workThreads: "hidden", botList: DEFAULT_BOT_LIST_VIEW, threadSourceFilter: "all", threadSort: "recent", workspaceAvatarColors: {}, workspaceViews: {}, sidebarRailHoverPreview: true });
  for (const threadGrouping of ["none", "workspace", "activity", "source", "provider"]) {
    const saved = { ...legacy, sidebarMode: "bots", activeAppId: null, homeWidgets: [], botsHome: "routines", inboxView: "all", threadGrouping, workThreads: "visible", botList: DEFAULT_BOT_LIST_VIEW, threadSourceFilter: "all", threadSort: "recent", workspaceAvatarColors: {}, workspaceViews: {}, sidebarRailHoverPreview: true };
    assert.deepEqual(parseSidebarPreferences(JSON.stringify(saved)), saved);
  }
  assert.equal(parseSidebarPreferences(JSON.stringify({ ...legacy, memberThreads: "visible" })).workThreads, "visible", "the older member-thread choice carries over");
  assert.deepEqual(parseSidebarPreferences(JSON.stringify({ ...legacy, threadGrouping: "invalid" })), { ...legacy, sidebarMode: "threads", activeAppId: null, homeWidgets: [], botsHome: "bots", inboxView: "all", threadGrouping: "none", workThreads: "hidden", botList: DEFAULT_BOT_LIST_VIEW, threadSourceFilter: "all", threadSort: "recent", workspaceAvatarColors: {}, workspaceViews: {}, sidebarRailHoverPreview: true });
});

test("a saved Mobile page opens Threads on launch without dropping other preferences", () => {
  const saved = parseSidebarPreferences(JSON.stringify({ pinnedWorkspaceIds: ["a"], toolPins: {}, sidebarMode: "mobile" }));
  assert.equal(saved.sidebarMode, "threads");
  assert.deepEqual(saved.pinnedWorkspaceIds, ["a"]);
});

test("tool navigation is scoped to workspace and capability", () => {
  const route = { projectId: "a", tool: "worktrees" } as const;
  assert.equal(resolveWorkspaceToolRoute(route, "a", project), route);
  assert.equal(resolveWorkspaceToolRoute(route, "b", project), null);
  assert.equal(resolveWorkspaceToolRoute(route, null, null), null);
  assert.equal(resolveWorkspaceToolRoute(route, "a", { ...project, versionControl: "none" }), null);
  assert.equal(resolveWorkspaceToolRoute(null, "a", project), null);
});

test("workspace activity includes workflow runs without leaking unmapped or other-workspace threads", () => {
  const threads = [{ workspaceId: "native-a", active: true, attention: true }, { workspaceId: "native-b", active: true, attention: true }];
  const terminals = [{ status: "running", isBusy: true }, { status: "running", isBusy: false }, { status: "stopped", isBusy: true }] as const;
  const runs = [{ projectId: "a", status: "running" }, { projectId: "a", status: "paused" }, { projectId: "b", status: "running" }, { projectId: "a", status: "completed" }] as const;
  assert.deepEqual(workspaceActivity("a", "native-a", threads, terminals, runs), { running: 3, attention: 2 });
  assert.deepEqual(workspaceActivity("a", undefined, threads, [], []), { running: 0, attention: 0 });
});

test("retired Changes views cannot reopen and their pins are removed without losing preferences, while Files carries over", () => {
  const saved = parseSidebarPreferences(JSON.stringify({
    pinnedWorkspaceIds: ["a"], threadGrouping: "activity",
    toolPins: { a: ["files", "documents", "changes", "development", "browser"] },
    workspaceViews: {
      a: { activeTool: "files", documentPath: "notes/keep.md" },
      b: { activeTool: "changes" },
      c: { activeTool: "worktrees" }
    }
  }));
  assert.deepEqual(saved.toolPins.a, ["files", "documents", "browser"]);
  assert.deepEqual(saved.pinnedWorkspaceIds, ["a"]);
  assert.equal(saved.threadGrouping, "activity");
  assert.equal(saved.workspaceViews.a?.activeTool, "files");
  assert.equal(saved.workspaceViews.b?.activeTool, null);
  assert.equal(saved.workspaceViews.a?.documentPath, "notes/keep.md");
  assert.equal(saved.workspaceViews.c?.activeTool, "worktrees");
  assert.deepEqual(parseSidebarPreferences(JSON.stringify(saved)), saved);
  assert.deepEqual(availableWorkspaceTools(true), ["worktrees", "merge-requests", "issues", "files", "documents", "library", "tasks", "terminals", "browser", "workflows"]);
});

test("thread source filters persist and invalid or older preferences retain other saved choices", () => {
  const original = parseSidebarPreferences(JSON.stringify({ pinnedWorkspaceIds: ["a"], toolPins: {}, threadGrouping: "source" }));
  assert.equal(original.threadSourceFilter, "all");
  for (const threadSourceFilter of ["all", "nora", "external", "codex-cli", "codex-desktop", "claude-cli", "claude-desktop"] as const) {
    const saved = { ...original, threadSourceFilter };
    assert.deepEqual(parseSidebarPreferences(JSON.stringify(saved)), saved);
  }
  const recovered = parseSidebarPreferences(JSON.stringify({ ...original, threadSourceFilter: "invalid" }));
  assert.equal(recovered.threadSourceFilter, "all");
  assert.equal(recovered.threadGrouping, "source");
  assert.deepEqual(recovered.pinnedWorkspaceIds, ["a"]);
});


test("MR navigation and pins persist for repositories and stay unavailable for plain folders", () => {
  const route = { projectId: "a", tool: "merge-requests" } as const;
  assert.equal(resolveWorkspaceToolRoute(route, "a", project), route);
  assert.equal(resolveWorkspaceToolRoute(route, "a", { ...project, versionControl: "none" }), null);
  assert.equal(resolveWorkspaceToolRoute(route, "b", project), null);
  const saved = parseSidebarPreferences(JSON.stringify({ pinnedWorkspaceIds: [], toolPins: { a: ["merge-requests"] }, workspaceViews: { a: { activeTool: "merge-requests" } } }));
  assert.deepEqual(saved.toolPins.a, ["merge-requests"]);
  assert.equal(saved.workspaceViews.a?.activeTool, "merge-requests");
  assert.deepEqual(parseSidebarPreferences(JSON.stringify(saved)), saved);
});

 test("issues tool routes and pins survive preference restoration", () => {
  const saved = parseSidebarPreferences(JSON.stringify({ pinnedWorkspaceIds: [], toolPins: { a: ["issues"] }, workspaceViews: { a: { activeTool: "issues" } } }));
  assert.deepEqual(saved.toolPins.a, ["issues"]);
  assert.equal(saved.workspaceViews.a?.activeTool, "issues");
  assert.ok(availableWorkspaceTools(true).includes("issues"));
  assert.ok(!availableWorkspaceTools(false).includes("issues"));
});

test("active workspace tools switch the main sidebar view into that tool's mode for the active workspace only", () => {
  assert.equal(resolveWorkspaceSidebarView("threads", { projectId: "a", tool: "documents" }, "a"), "documents");
  assert.equal(resolveWorkspaceSidebarView("bots", { projectId: "a", tool: "terminals" }, "a"), "terminals");
  assert.equal(resolveWorkspaceSidebarView("inbox", { projectId: "a", tool: "browser" }, "a"), "browser");
  assert.equal(resolveWorkspaceSidebarView("threads", { projectId: "a", tool: "merge-requests" }, "a"), "merge-requests");
  assert.equal(resolveWorkspaceSidebarView("threads", { projectId: "a", tool: "issues" }, "a"), "issues");
  assert.equal(resolveWorkspaceSidebarView("threads", { projectId: "a", tool: "worktrees" }, "a"), "worktrees");
  assert.equal(resolveWorkspaceSidebarView("threads", { projectId: "a", tool: "tasks" }, "a"), "tasks");
  assert.equal(resolveWorkspaceSidebarView("threads", { projectId: "a", tool: "workflows" }, "a"), "workflows");
  assert.equal(resolveWorkspaceSidebarView("threads", { projectId: "a", tool: "library" }, "a"), "library");
  assert.equal(resolveWorkspaceSidebarView("threads", { projectId: "a", tool: "documents" }, "b"), "threads");
  assert.equal(resolveWorkspaceSidebarView("threads", { projectId: "a", tool: "terminals" }, null), "threads");
  assert.equal(resolveWorkspaceSidebarView("apps", null, "a"), "apps");
});

test("tool sidebar search configuration, browser host formatting, and text filtering work across modes", () => {
  assert.equal(getSidebarSearchConfig("terminals", "notes", null).placeholder, "Search terminals…");
  assert.equal(getSidebarSearchConfig("browser", "notes", null).placeholder, "Search tabs…");
  assert.equal(getSidebarSearchConfig("merge-requests", "notes", "github").placeholder, "Search pull requests…");
  assert.equal(getSidebarSearchConfig("merge-requests", "notes", "gitlab").placeholder, "Search merge requests…");
  assert.equal(getSidebarSearchConfig("issues", "notes", "github").placeholder, "Search issues…");
  assert.equal(getSidebarSearchConfig("documents", "specs", null).placeholder, "Search specs…");
  assert.equal(getSidebarSearchConfig("library", "notes", null).visible, false);
  assert.equal(getSidebarSearchConfig("inbox", "notes", null).visible, false);

  assert.equal(formatBrowserTabHost("about:blank"), "Blank tab");
  assert.equal(formatBrowserTabHost("http://localhost:3000/"), "localhost:3000");
  assert.equal(formatBrowserTabHost("https://example.com/docs/intro"), "example.com/docs/intro");
  assert.equal(formatBrowserTabHost("not-a-url"), "not-a-url");

  const rows = [{ name: "Dev server" }, { name: "Git shell" }];
  assert.deepEqual(filterBySearchText(rows, "  ", (row) => row.name), rows);
  assert.deepEqual(filterBySearchText(rows, "server", (row) => row.name), [rows[0]]);
});

test("workspace document path kind resolution and filtering match notes and specs", () => {
  assert.equal(resolveWorkspaceDocumentKindForPath(".nora/notes/note-1.md"), "notes");
  assert.equal(resolveWorkspaceDocumentKindForPath(".nora/specs/spec-1.md"), "specs");
  assert.equal(resolveWorkspaceDocumentKindForPath("README.md"), null);

  const docs = [
    { path: ".nora/notes/a.md", title: "Release Checklist" },
    { path: ".nora/notes/b.md", title: "Architecture Notes" }
  ];
  assert.deepEqual(filterWorkspaceDocuments(docs, "  "), docs);
  assert.deepEqual(filterWorkspaceDocuments(docs, "release"), [docs[0]]);
  assert.deepEqual(filterWorkspaceDocuments(docs, "SPEC"), []);
});

test("Work navigation excludes developer tools even with Git and saved pins", () => {
  const all = availableWorkspaceTools(true);
  const work = availableWorkspaceTools(true, "work");
  assert.deepEqual(work, availableWorkspaceTools(false, "work"));
  assert.deepEqual(workspaceToolPins(work, all, []), ["documents", "library", "tasks", "browser", "workflows"]);
  assert.deepEqual(all.filter((id) => !work.includes(id)), ["worktrees", "merge-requests", "issues", "files", "terminals"]);
  assert.deepEqual(workspaceToolLabels(work, "work"), ["Knowledge", "Library", "Tasks", "Browser", "Workflows"]);
  assert.doesNotMatch(workspaceToolLabels(work, "work").join(" "), /files|terminal|git|diff|worktree|merge|MRs|issues|repo|branch|checkout|CLI/i);
});

test("stale Work settings cannot hide Terminals for a Developer", () => {
  const settings = readPersonalization({
    defaultRole: { id: "developer" }, experience: "work", workspaceRoles: { other: { id: "writing" } }
  });
  assert.equal(settings.defaultRole?.id, "developer");
  assert.equal(settings.workspaceRoles.other.id, "writing");
  assert.equal("experience" in settings, false);
  for (const git of [true, false]) {
    const tools = availableWorkspaceTools(git, effectiveExperience(settings));
    const defaults = defaultWorkspaceToolPins(settings.defaultRole.id);
    assert.ok(workspaceToolPins(tools, undefined, defaults).includes("terminals"));
    assert.deepEqual(workspaceToolPins(tools, ["browser"], defaults), ["browser"]);
  }
  const work = readPersonalization({ defaultRole: { id: "writing" }, experience: "developer", workspaceRoles: {} });
  assert.ok(!availableWorkspaceTools(true, effectiveExperience(work)).includes("terminals"));
});
