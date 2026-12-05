import type { ChangesPanelFilesSlice } from "@/components/app/types/changesPanel.types";

export type NewWorkspaceFilePathInput = {
  /** Workspace-relative folder; empty means the project root. Missing folders are created with the file. */
  folder: string;
  name: string;
  existingFilePaths: readonly string[];
  existingDirectoryPaths: readonly string[];
};

export type NewWorkspaceFilePathResult =
  | { ok: true; path: string }
  | { ok: false; message: string };

export type NewFileDialogProps = {
  files: ChangesPanelFilesSlice;
  /** The open file, whose folder the dialog suggests first. */
  activePath: string | null;
  onClose: () => void;
};
