import type { ChangesPanelFilesSlice, ChangesPanelSectionFileHandlers } from "@/components/app/types/changesPanel.types";
import type { WorkspaceSearchResult } from "@shared/appTypes";
import type { ReactNode } from "react";

/** The workspace file tree and its file actions, shared by the changes column and the Files sidebar. */
export type WorkspaceFilesValue = {
  files: ChangesPanelFilesSlice;
  /** The editor's active file, highlighted in the tree. */
  activePath: string | null;
};

export type WorkspaceFilesProviderProps = {
  fileHandlers: ChangesPanelSectionFileHandlers;
  activePath: string | null;
  children: ReactNode;
};

export type WorkspaceFileTreeProps = {
  files: ChangesPanelFilesSlice;
  activePath: string | null;
  /** Content search only runs while the tree is on screen. */
  searchEnabled: boolean;
};

export type SearchFiles = (query: string, caseSensitive: boolean) => Promise<WorkspaceSearchResult[]>;

export type SearchableFileTreeProps = Omit<WorkspaceFileTreeProps, "searchEnabled"> & { search: WorkspaceFileSearch };

export type WorkspaceFileSearch = {
  query: string;
  results: WorkspaceSearchResult[];
  isSearching: boolean;
  isCaseSensitive: boolean;
  setQuery: (query: string) => void;
  setIsCaseSensitive: (caseSensitive: boolean) => void;
};
