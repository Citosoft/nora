import { isWorkspaceTaskMarkdownPath } from "@/components/app/logic/workspaceNoraPaths";
import type { FileEditorTab } from "@/components/app/types";
import type { FilesCenterView, ResolveFilesCenterViewInput } from "@/components/app/types/filesCenter.types";

/** File tabs that belong to Files mode: everything open in the project except task files, which the Tasks tool owns. */
export function filterFilesModeEditorTabs(tabs: readonly FileEditorTab[], projectId: string): FileEditorTab[] {
  return tabs.filter((tab) => tab.projectId === projectId && !isWorkspaceTaskMarkdownPath(tab.path));
}

/** The Files-mode file tab in focus: the editor's active path when it is a Files tab, otherwise the last one opened. */
export function resolveActiveFilesModeTab(tabs: readonly FileEditorTab[], activePath: string | null | undefined): FileEditorTab | null {
  return tabs.find((tab) => tab.path === activePath) ?? tabs.at(-1) ?? null;
}

/** An open diff wins while it is the active content; otherwise the active file shows. */
export function resolveFilesCenterView(input: ResolveFilesCenterViewInput): FilesCenterView {
  const showDiff = input.activeWorkspaceContentTab === "diff" || !input.activeFileTab;
  if (showDiff && input.isDiffExpanded) {
    if (input.isFullDiffExpanded) return { kind: "diff-full" };
    if (input.selectedDiffChange) return { kind: "diff-file", change: input.selectedDiffChange };
  }
  return input.activeFileTab ? { kind: "file", tab: input.activeFileTab } : { kind: "empty" };
}
