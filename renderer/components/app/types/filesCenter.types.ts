import type { FileEditorTab } from "@/components/app/types";
import type { ChangeEntry } from "@shared/appTypes";

/** What the Files-mode center shows: a diff, the open file, or a prompt to open one. */
export type FilesCenterView =
  | { kind: "diff-full" }
  | { kind: "diff-file"; change: ChangeEntry }
  | { kind: "file"; tab: FileEditorTab }
  | { kind: "empty" };

export type ResolveFilesCenterViewInput = {
  activeWorkspaceContentTab: "file" | "diff" | null;
  isDiffExpanded: boolean;
  isFullDiffExpanded: boolean;
  selectedDiffChange: ChangeEntry | null;
  activeFileTab: FileEditorTab | null;
};
