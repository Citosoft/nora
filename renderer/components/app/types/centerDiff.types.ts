import type { ChangeEntry } from "@shared/appTypes";
import type { ResolvedTheme, TaskEditorState } from "@/components/app/types";
import type { Dispatch, SetStateAction } from "react";

/** A thread checkout's branch, compared from its merge base with the default branch. */
export interface ThreadBranchDiffTarget {
  projectId: string;
  checkoutPath: string;
  branch: string;
  baseBranch: string | null;
}

/** One file to scroll to when the viewer opens; a fresh object per request so reopening the same file scrolls again. */
export interface DiffFileFocus { path: string; }

/** What the center full-diff viewer shows: the active workspace's working tree, or one thread's branch. */
export type CenterDiffSource =
  | { kind: "workspace"; focus: DiffFileFocus | null }
  | { kind: "branch"; target: ThreadBranchDiffTarget };

export interface CenterDiffPorts {
  source: CenterDiffSource;
  openWorkspaceDiff(): void;
  /** Opens the workspace diff scrolled to one file, for previews too large to show inline. */
  openWorkspaceFileDiff(path: string): void;
  openBranchDiff(target: ThreadBranchDiffTarget): void;
  /** Shows the selected change's single-file diff after the changes list selects it. */
  openChangeDiff(): void;
}

export interface CenterDiffStateSetters {
  setTaskEditorState: Dispatch<SetStateAction<TaskEditorState | null>>;
  setIsTaskBoardOpen: Dispatch<SetStateAction<boolean>>;
  setIsCenterFullDiffExpanded: Dispatch<SetStateAction<boolean>>;
  setIsCenterDiffExpanded: Dispatch<SetStateAction<boolean>>;
  setActiveWorkspaceContentTab: Dispatch<SetStateAction<"file" | "diff" | null>>;
}

export interface CenterDiffOpenDeps extends CenterDiffStateSetters {
  /** Switches the workspace to Files mode, where diffs are shown. */
  revealFiles(): void;
}

export interface CenterDiffControllerInput extends CenterDiffStateSetters {
  /** Closing the viewer returns it to the workspace source, so later opens from shortcuts show workspace changes. */
  fullDiffOpen: boolean;
}

export interface FullDiffViewerProps {
  changes: ChangeEntry[];
  resolvedTheme: ResolvedTheme;
  focus?: DiffFileFocus | null;
}

export interface DiffFileCardProps {
  change: ChangeEntry;
  resolvedTheme: ResolvedTheme;
  /** The viewer's scroll container; cards render their lines only while near its visible area. */
  scrollRoot: HTMLElement | null;
}

export interface CenterFullDiffProps {
  snapshotChanges: ChangeEntry[];
  resolvedTheme: ResolvedTheme;
}

export interface ThreadBranchDiffViewProps {
  target: ThreadBranchDiffTarget;
  resolvedTheme: ResolvedTheme;
}
