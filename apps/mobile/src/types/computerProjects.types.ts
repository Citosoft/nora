import type { FolderListing } from "@shared/types/remote-access/workspaces.types";

export interface FolderBrowserApi {
  listing: FolderListing | null;
  loading: boolean;
  error: string | null;
  browse: (path: string) => void;
}
export interface AddProjectApi {
  /** What is happening while a project is being added. */
  progress: string | null;
  /** Only a clone can be stopped. */
  cloning: boolean;
  cancelling: boolean;
  error: string | null;
  addFolder: (path: string) => Promise<boolean>;
  clone: (repository: string) => Promise<boolean>;
  cancelClone: () => void;
}
