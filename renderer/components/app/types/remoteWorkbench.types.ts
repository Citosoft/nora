import type { CommitHistoryEntry, WorkspaceSearchResult } from "@shared/appTypes";
import type { CheckoutChanges, RemoteFileContent, RemoteTerminal, WorkbenchRequest, WorkbenchResponse } from "@shared/types/remote-access/workbench.types";
import type { RemoteHost, RemoteHostContent } from "./remoteRuntimes.types";
import type { WorkspaceToolId } from "./workspaceNavigation.types";

/** The rail tools that work on another computer. */
export type RemoteToolId = Extract<WorkspaceToolId, "files" | "terminals">;
export type ChangedFile = CheckoutChanges["files"][number];
/** Something read from the computer: the last answer stays while it is read again or cannot be. */
export interface RemoteReading<T> { value: T | null; loading: boolean; error: string | null }
export interface RemoteFileTree { paths: string[]; directories: string[]; truncated: boolean }

interface RemoteDocumentBase { id: string; checkoutPath: string | null; path: string; error: string | null }
export interface RemoteFileDocument extends RemoteDocumentBase {
  kind: "file";
  /** Null until it has first been read. */
  content: RemoteFileContent | null;
  /** The text as edited here; the same as the file's while nothing has changed. */
  draft: string;
  saving: boolean;
}
export interface RemoteDiffDocument extends RemoteDocumentBase {
  kind: "diff";
  /** Null for a change that is not committed. */
  commit: string | null;
  file: ChangedFile;
  diff: string | null;
}
export type RemoteDocument = RemoteFileDocument | RemoteDiffDocument;
export interface InspectedCommit { entry: CommitHistoryEntry; files: ChangedFile[] | null }
export type GitAction = "commit" | "push" | "pull" | "discard" | "switch-branch";

/** One workspace on another computer, as this window shows it. */
export interface RemoteBench {
  /** The tool in place of its threads; null while its threads are shown. */
  tool: RemoteToolId | null;
  /** The checkout of the thread on screen; null for the workspace's own folder. Files and changes are read there. */
  checkoutPath: string | null;
  tree: RemoteReading<RemoteFileTree>;
  changes: RemoteReading<CheckoutChanges>;
  commit: InspectedCommit | null;
  /** The Git action under way, and why the last one failed. */
  gitAction: GitAction | null;
  gitError: string | null;
  documents: readonly RemoteDocument[];
  activeDocumentId: string | null;
  terminals: RemoteReading<readonly RemoteTerminal[]>;
  activeTerminalId: string | null;
}
export interface RemoteWorkbenchDeps {
  /** Rejects with a message for the user. */
  request(request: WorkbenchRequest): Promise<WorkbenchResponse>;
  /** Ends this window's connection to a terminal that has been closed. */
  releaseTerminal(terminalId: string): void;
}
export interface RemoteWorkbench {
  snapshot(workspaceId: string): RemoteBench;
  subscribe(listener: () => void): () => void;
  showTool(workspaceId: string, tool: RemoteToolId | null): void;
  /** Reads files and changes from this checkout from now on. */
  follow(workspaceId: string, checkoutPath: string | null): void;
  refreshTree(workspaceId: string): Promise<void>;
  refreshChanges(workspaceId: string): Promise<void>;
  refreshTerminals(workspaceId: string): Promise<void>;
  /** Reads the document on screen again, unless it has been edited here. */
  refreshDocument(workspaceId: string): Promise<void>;
  search(workspaceId: string, query: string, caseSensitive: boolean): Promise<WorkspaceSearchResult[]>;
  openFile(workspaceId: string, path: string): void;
  openDiff(workspaceId: string, file: ChangedFile): void;
  selectDocument(workspaceId: string, id: string): void;
  closeDocument(workspaceId: string, id: string): void;
  editFile(workspaceId: string, id: string, draft: string): void;
  /** Saves the text given, which the editor may not have reported yet. */
  saveFile(workspaceId: string, id: string, draft: string): Promise<void>;
  /** Drops what was edited here and reads the file as it is on the computer. */
  reloadFile(workspaceId: string, id: string): Promise<void>;
  /** These reject with a message for the user. */
  createFile(workspaceId: string, path: string): Promise<void>;
  createDirectory(workspaceId: string, path: string): Promise<void>;
  renameFile(workspaceId: string, from: string, to: string): Promise<void>;
  deleteFile(workspaceId: string, path: string): Promise<void>;
  inspectCommit(workspaceId: string, entry: CommitHistoryEntry | null): Promise<void>;
  /** Answers whether it worked; the reason it did not is in `gitError`. */
  commitChanges(workspaceId: string, message: string, paths: string[]): Promise<boolean>;
  push(workspaceId: string): Promise<boolean>;
  pull(workspaceId: string): Promise<boolean>;
  discard(workspaceId: string, path: string): Promise<boolean>;
  switchBranch(workspaceId: string, branch: string): Promise<boolean>;
  openTerminal(workspaceId: string): Promise<void>;
  selectTerminal(workspaceId: string, terminalId: string): void;
  closeTerminal(workspaceId: string, terminalId: string): Promise<void>;
}

/** The workspace on screen from another computer, with what is open in it. */
export interface RemoteWorkspaceBench {
  runtimeId: string;
  workspaceId: string;
  workbench: RemoteWorkbench;
  bench: RemoteBench;
  /** Nothing can be read or changed while it is away. */
  online: boolean;
}
export interface RemoteToolSelection {
  tools: readonly WorkspaceToolId[];
  /** False while Bots, Inbox, Apps or Home covers the workspace. */
  onScreen: boolean;
  /** Null while its threads are shown, or it is covered. */
  active: RemoteToolId | null;
  /** Null goes back to its threads. Either way the workspace comes back on screen. */
  select(tool: RemoteToolId | null): void;
}
export interface RemoteBenchProps { remote: RemoteWorkspaceBench }
export interface RemoteToolSidebarProps extends RemoteBenchProps { tool: RemoteToolId; query: string; collapsed: boolean }
export interface RemoteToolCenterProps extends RemoteBenchProps { host: RemoteHost; tool: RemoteToolId }
export interface RemoteFileViewProps extends RemoteBenchProps { document: RemoteFileDocument }
export interface RemoteDiffViewProps { document: RemoteDiffDocument }
export interface RemoteTerminalViewProps { runtimeId: string; terminal: RemoteTerminal; online: boolean }
export interface RemoteChangesColumnProps { host: RemoteHost; collapsed: boolean }
export interface RemoteGitPanelProps extends RemoteBenchProps { git: NonNullable<CheckoutChanges["git"]>; files: readonly ChangedFile[] }
export type RemoteTerminalStatus = "connecting" | "connected" | "reconnecting" | "exited" | "missing";
export type RemoteContentReading = Pick<RemoteHostContent, "threads" | "workbench">;
