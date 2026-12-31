import type { CloneRepositoryOptions } from "@main/types/githubRepoClone.types";
import type { CloneState, WorkspacesRequest, WorkspacesResponse } from "@shared/types/remote-access/workspaces.types";

export interface Clone { state: CloneState; controller: AbortController }
/** Lets the account's other devices add workspaces to this computer. */
export interface RemoteWorkspaces {
  handle(request: WorkspacesRequest): Promise<WorkspacesResponse>;
  /** Stops any clone still running. */
  close(): void;
}
export interface RemoteWorkspacesDeps {
  /** Offers a folder as a workspace, without changing what is open on this computer. Returns the workspace's ID. */
  addFolder(path: string): Promise<string>;
  clone(options: CloneRepositoryOptions): Promise<string>;
  homeDirectory: string;
  nextId(): string;
}
