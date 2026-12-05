import { filterFilesModeEditorTabs, resolveActiveFilesModeTab, resolveFilesCenterView } from "@/components/app/logic/filesCenter";
import type { FileEditorTab } from "@/components/app/types";
import type { ChangeEntry } from "@shared/appTypes";
import assert from "node:assert/strict";
import test from "node:test";

const change: ChangeEntry = { path: "src/readme.md", status: "modified", additions: 1, deletions: 0, diff: "" };

function fileTab(path: string, projectId = "p1"): FileEditorTab {
  return { projectId, path, rootPath: null, kind: "text", content: "", savedContent: "", imageDataUrl: null,
    imageMimeType: null, isLoading: false, isSaving: false, errorMessage: null };
}

const base = { activeWorkspaceContentTab: null, isDiffExpanded: false, isFullDiffExpanded: false, selectedDiffChange: null, activeFileTab: null } as const;

test("filterFilesModeEditorTabs keeps the project's files and leaves task files to the Tasks tool", () => {
  const tabs = [fileTab("src/a.ts"), fileTab(".nora/tasks/todo.md"), fileTab("src/b.ts", "p2"), fileTab(".nora/notes/idea.md")];
  assert.deepEqual(filterFilesModeEditorTabs(tabs, "p1").map((tab) => tab.path), ["src/a.ts", ".nora/notes/idea.md"]);
});

test("resolveActiveFilesModeTab falls back to the last opened file when the active path is elsewhere", () => {
  const tabs = [fileTab("src/a.ts"), fileTab("src/b.ts")];
  assert.equal(resolveActiveFilesModeTab(tabs, "src/a.ts")?.path, "src/a.ts");
  assert.equal(resolveActiveFilesModeTab(tabs, ".nora/tasks/todo.md")?.path, "src/b.ts");
  assert.equal(resolveActiveFilesModeTab([], "src/a.ts"), null);
});

test("resolveFilesCenterView prefers the full diff while the diff is active", () => {
  const view = resolveFilesCenterView({ ...base, activeWorkspaceContentTab: "diff", isDiffExpanded: true, isFullDiffExpanded: true, selectedDiffChange: change, activeFileTab: fileTab("src/a.ts") });
  assert.deepEqual(view, { kind: "diff-full" });
});

test("resolveFilesCenterView shows the selected change's diff", () => {
  const view = resolveFilesCenterView({ ...base, activeWorkspaceContentTab: "diff", isDiffExpanded: true, selectedDiffChange: change });
  assert.deepEqual(view, { kind: "diff-file", change });
});

test("resolveFilesCenterView shows the active file once the file tab is selected over an open diff", () => {
  const tab = fileTab("src/a.ts");
  const view = resolveFilesCenterView({ ...base, activeWorkspaceContentTab: "file", isDiffExpanded: true, selectedDiffChange: change, activeFileTab: tab });
  assert.deepEqual(view, { kind: "file", tab });
});

test("resolveFilesCenterView shows an open diff when no file is open, and the empty state when nothing is", () => {
  assert.deepEqual(resolveFilesCenterView({ ...base, isDiffExpanded: true, selectedDiffChange: change }), { kind: "diff-file", change });
  assert.deepEqual(resolveFilesCenterView(base), { kind: "empty" });
});
