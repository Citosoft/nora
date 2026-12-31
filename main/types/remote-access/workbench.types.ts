import type { ChangeEntry, CommitHistoryEntry, WorkspaceSearchResult } from "@shared/appTypes";
import type { ProjectVersionControl } from "@shared/types/workspace.types";
import type { FilesRequest, RemoteTerminal, TerminalSize, TerminalsRequest, WorkbenchResponse } from "@shared/types/remote-access/workbench.types";
import type { WorkspaceGitExec, WorkspaceTarget } from "@main/types/internal.types";

export interface WorkbenchWorkspace { id: string; path: string; /** Nora's own workspace never runs Git. */ personal: boolean }
export interface WorkbenchCheckout { workspaceId: string; target: WorkspaceTarget; versionControl: ProjectVersionControl }

/** The file and Git work this computer already does for its own window. */
export interface WorkbenchOperations {
  execGit: WorkspaceGitExec;
  listFiles(target: WorkspaceTarget, versionControl: ProjectVersionControl): Promise<string[]>;
  listDirectories(target: WorkspaceTarget, versionControl: ProjectVersionControl): Promise<string[]>;
  search(target: WorkspaceTarget, query: string, caseSensitive: boolean, versionControl: ProjectVersionControl): Promise<WorkspaceSearchResult[]>;
  /** The file's place on disk; rejects a path outside the workspace. */
  locate(target: WorkspaceTarget, workspaceId: string, path: string): Promise<string>;
  imageType(path: string): string;
  write(target: WorkspaceTarget, workspaceId: string, path: string, text: string): Promise<void>;
  createDirectory(target: WorkspaceTarget, workspaceId: string, path: string): Promise<void>;
  move(target: WorkspaceTarget, workspaceId: string, from: string, to: string): Promise<void>;
  remove(target: WorkspaceTarget, workspaceId: string, path: string): Promise<void>;
  readChanges(target: WorkspaceTarget): Promise<ChangeEntry[]>;
  readBranch(target: WorkspaceTarget): Promise<string>;
  readBranches(target: WorkspaceTarget): Promise<string[]>;
  readHistory(target: WorkspaceTarget): Promise<CommitHistoryEntry[]>;
  readCommit(target: WorkspaceTarget, hash: string): Promise<ChangeEntry[]>;
  commit(target: WorkspaceTarget, message: string, paths: string[] | null): Promise<void>;
  push(target: WorkspaceTarget): Promise<void>;
  pull(target: WorkspaceTarget): Promise<void>;
  discard(target: WorkspaceTarget, path: string, status: string): Promise<void>;
}
export interface WorkbenchDeps {
  operations: WorkbenchOperations;
  /** The workspaces offered to other devices now. */
  workspaces(): readonly WorkbenchWorkspace[];
}
/** Files and Git for the account's other devices. */
export interface WorkbenchFiles {
  handle(request: FilesRequest): Promise<WorkbenchResponse>;
  /** Resolves a workspace or one of its worktrees; rejects anything else. */
  checkout(workspaceId: string, checkoutPath: string | null): Promise<WorkbenchCheckout>;
}

export interface ShellProcess {
  write(data: string): void;
  resize(size: TerminalSize): void;
  kill(): void;
}
export interface ShellHandlers { onData(data: string): void; onExit(exitCode: number): void }
export type StartShell = (directory: string, size: TerminalSize, handlers: ShellHandlers) => ShellProcess;
export interface TerminalOutput { data: string; end: number; restart: boolean }
export interface AttachedTerminal {
  /** Output past `after`; null when there is none. */
  read(after: number): TerminalOutput | null;
  /** Null once the terminal has been closed. */
  status(): Pick<RemoteTerminal, "exitCode"> | null;
  write(data: string): void;
  resize(size: TerminalSize): void;
  detach(): void;
}
export interface WorkbenchTerminalsDeps { startShell: StartShell; nextId(): string; checkout: WorkbenchFiles["checkout"] }
/** Shells on this computer for the account's other devices; they keep running with nobody watching. */
export interface WorkbenchTerminals {
  handle(request: TerminalsRequest): Promise<WorkbenchResponse>;
  /** `onChange` is called for new output, when the shell ends and when the terminal is closed. Null when there is no such terminal. */
  attach(terminalId: string, onChange: () => void): AttachedTerminal | null;
  close(): void;
}
export interface HostedTerminal {
  workspaceId: string;
  details: RemoteTerminal;
  shell: ShellProcess | null;
  /** The newest output, ending at `end`. */
  recent: string;
  end: number;
  watchers: Set<() => void>;
}
