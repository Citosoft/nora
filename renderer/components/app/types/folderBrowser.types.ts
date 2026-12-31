import type { FolderListing } from "@shared/types/remote-access/workspaces.types";

export interface FolderBreadcrumb { label: string; path: string }
/** Browsing the folders of a computer other than this one, one folder at a time. */
export interface FolderBrowserState {
  /** The folder last read; kept while the next one loads and when it cannot be read. */
  listing: FolderListing | null;
  loading: boolean;
  error: string | null;
  showHidden: boolean;
  setShowHidden(show: boolean): void;
  filter: string;
  setFilter(filter: string): void;
  /** Opens a folder; `~` is the home folder. */
  browse(path: string): Promise<void>;
  /** Asks again for the folder last asked for. */
  reload(): Promise<void>;
  /** Forgets everything read, ignoring any answer still on its way. */
  reset(): void;
}
export interface RemoteFolderBrowserProps {
  browser: FolderBrowserState;
  /** Names the computer being browsed. */
  label: string;
  /** Offers a Select button on each folder. */
  onSelect?: (path: string) => void;
}
