import type { ReactNode, Ref } from "react";
import type { NativeBoot } from "@shared/ipc/types/personalizationGateway.types";
import type { RemoteRuntimesBridge } from "@shared/ipc/types/remoteRuntimesGateway.types";
import type { AccountPlan } from "@shared/types/remote-access/plan.types";
import type { RemoteRuntime, RemoteRuntimesView, SshServerTarget } from "@shared/types/remote-access/remoteRuntimes.types";
import type { RoutineSource } from "./routineSource.types";
import type { BotDefinitionsRequest } from "@shared/types/remote-access/botDefinitions.types";
import type { WorkspacesRequest, WorkspacesResponse } from "@shared/types/remote-access/workspaces.types";
import type { InboxItem } from "@shared/types/inbox/inbox.types";
import type { FolderBrowserState } from "./folderBrowser.types";
import type { InboxStore, ThreadUnreadSource } from "./inbox.types";
import type { RemoteWorkbench } from "./remoteWorkbench.types";
import type { ThreadWorkspaceSnapshot, ThreadWorkspaceStore } from "./thread-workspace/state.types";
import type { SidebarMode, WorkspaceToolId } from "./workspaceNavigation.types";

/** What this window last read from another computer; kept while it is offline. */
export interface RemoteHostContent { boot: NativeBoot; threads: ThreadWorkspaceStore; workbench: RemoteWorkbench }
export interface RemoteHost {
  runtime: RemoteRuntime;
  /** Null until its workspaces have been read once. */
  content: RemoteHostContent | null;
  /** Why its workspaces could not be read, while it is connected. */
  error: string | null;
  /** Its inbox as last read; `inboxItems` are the items in it, so views re-render when they change. */
  inbox: InboxStore;
  inboxItems: readonly InboxItem[];
}
/** What has been read of a computer's workspaces, apart from its inbox. */
export type RemoteHostReading = Pick<RemoteHost, "runtime" | "content" | "error">;
export interface RemoteRuntimesState {
  status: RemoteRuntimesView["status"];
  message: string | null;
  hosts: readonly RemoteHost[];
  /** The computer whose workspace is chosen, or null while it is one of this computer's. */
  selectedId: string | null;
  /** `selectedId` while that workspace is on screen; null while a view of every workspace, such as Inbox or Home, covers it. */
  activeId: string | null;
  /** What is happening to the server being added or updated, if there is one. */
  serverStep: string | null;
  /** What the account may use; null until the account service has said. */
  plan: AccountPlan | null;
}
export interface RemoteRuntimesStoreDeps {
  client: RemoteRuntimesBridge;
  /** `online` tells whether the computer is connected at the time of the call. */
  createThreads(boot: NativeBoot, online: () => boolean, unread: ThreadUnreadSource): ThreadWorkspaceStore;
  createInbox(runtimeId: string): InboxStore;
  createWorkbench(runtimeId: string): RemoteWorkbench;
  createRoutines(runtimeId: string): RoutineSource;
}
export interface RemoteRuntimesStore {
  snapshot(): RemoteRuntimesState;
  subscribe(listener: () => void): () => void;
  /** Shows the connections main holds now and follows them; opens none by itself. Returns a stop function. */
  start(): () => void;
  /** Lists and connects to the account's other computers, and re-reads the workspaces of those already online. */
  refresh(): void;
  /** Changes the name every device shows for a computer; rejects when it could not be changed. */
  rename(runtimeId: string, name: string): Promise<void>;
  /** Takes an offline computer off the account; rejects when it could not be removed. */
  remove(runtimeId: string, uninstall: boolean): Promise<void>;
  /** Adds, installs or updates a server over SSH, or cancels that; rejects with a message for the user. */
  setUpServer: RemoteRuntimesBridge["setUpServer"];
  /** Finds folders on a computer and adds workspaces there; rejects with a message for the user. */
  workspaces: RemoteRuntimesBridge["workspaces"];
  /** Reads and signs in the agents on a computer; rejects with a message for the user. */
  agentAccounts: RemoteRuntimesBridge["agentAccounts"];
  /** Creates, changes or deletes a computer's bots and answers with its workspaces and bots afterwards; rejects with a message for the user. */
  changeBots(runtimeId: string, request: BotDefinitionsRequest): Promise<NativeBoot>;
  /** The routines that run on a computer; always the same one for a computer. */
  routines(runtimeId: string): RoutineSource;
  /** Reads a connected computer's workspaces and bots again, which it does not announce changes to. */
  reload(runtimeId: string): void;
  /** Shows a workspace just added to a computer, which this window has not read yet. */
  openAdded(runtimeId: string, workspaceId: string): Promise<void>;
  /** Shows a workspace on another computer. Does nothing until that computer's workspaces have been read. */
  open(runtimeId: string, workspaceId: string): void;
  /** Shows a thread on another computer; false when it is not known there or the computer's threads cannot be read. */
  openThread(runtimeId: string, conversationId: string): Promise<boolean>;
  /** Goes back to this computer's own workspace. */
  close(): void;
  /** Takes the other computer's workspace off screen but keeps it chosen, for `uncover` to bring back. */
  cover(): void;
  uncover(): void;
}

/** The computer something listed beside this one's own items is on. */
export interface ItemComputer {
  runtimeId: string;
  name: string;
  /** Offline items are the last known ones and cannot be answered or changed. */
  online: boolean;
  /** Its workspaces have been read, so its threads can be opened. */
  ready: boolean;
}
/** The computer a view's threads run on, when that is not this one. Features needing this computer's files or accounts check it. */
export type RemoteHostIdentity = Pick<RemoteRuntime, "runtimeId" | "name" | "environment" | "connection" | "offers">;
export interface RemoteThreadScopeProps { host: RemoteHost; content: RemoteHostContent; children: ReactNode }
/** The rail views that belong to the chosen computer. The rest gather every computer's items or are this computer's own. */
export type ComputerSidebarMode = Extract<SidebarMode, "threads" | "bots">;
export interface RemoteThreadCenterProps { host: RemoteHost; content: RemoteHostContent; mode: ComputerSidebarMode }
export interface RemoteThreadTabsProps extends RemoteHostViewProps { mode: ComputerSidebarMode }
/** What the workspace frame can show for a computer. */
export interface ComputerFeatures {
  /** The rail tools that work there. */
  tools: readonly WorkspaceToolId[];
  /** The changes column: its Git changes, commits and pull requests. */
  changes: boolean;
  terminalDock: boolean;
}
export interface WorkspaceComputer {
  /** Null for this computer. */
  host: RemoteHost | null;
  features: ComputerFeatures;
}
/** A computer whose threads have been read, with those threads as they are now. */
export interface RemoteHostThreads { host: RemoteHost; state: ThreadWorkspaceSnapshot }
export interface LocalMove {
  /** Whether a view that belongs to no computer's workspace is on screen: Inbox, Apps, Mobile or Home. */
  browsing: boolean;
  projectChanged: boolean;
  toolOpened: boolean;
  /** Whether the thread center now shows another thread or chat. */
  threadOpened: boolean;
}
export interface RemoteHostViewProps { host: RemoteHost }
export interface ComputerIconProps { environment: RemoteRuntime["environment"]; className?: string }
/** `onChoose` closes the switcher, then runs what was chosen. */
export interface RemoteWorkspaceListProps extends RemoteHostViewProps { query: string; onChoose(action: () => void): void }
export interface DeviceLabelProps extends Pick<RemoteRuntime, "environment" | "name"> { status: string | null }
/** A null `runtimeId` is this computer. */
export interface DeviceSelectProps {
  id?: string;
  hosts: readonly RemoteHost[];
  /** The chosen computer, or null for this one. */
  runtimeId: string | null;
  disabled?: boolean;
  /** Why a computer cannot be chosen, in a word or two; without it, every computer can be. */
  problemOf?(host: RemoteHost): string | null;
  onChange(runtimeId: string | null): void;
}
export interface DeviceDetailsProps { onClose(): void }
export interface OtherComputerRowProps extends RemoteHostViewProps, DeviceDetailsProps { onUpdate(): void }
export interface RenameComputerProps {
  name: string;
  /** Answers false when the failure is already shown elsewhere; rejects with a message for the user. */
  onRename(name: string): Promise<boolean>;
}
export interface ComputerNameFormProps { name: string; onSave: RenameComputerProps["onRename"]; onClose(): void }
export interface OtherComputerSettingsRowProps extends RemoteHostViewProps { onOpenUpdates(): void }
export interface RemoveRemoteComputerProps { runtime: RemoteRuntime }
export interface RemoveComputerFormProps extends RemoveRemoteComputerProps { onClose(): void }
/** `trigger` is the menu's button, which gets focus back when a form opened from the menu closes. */
export interface ComputerMenuProps { name: string; trigger: Ref<HTMLButtonElement>; children: ReactNode }
export interface ComputerSettingsRowProps extends Pick<RemoteRuntime, "environment" | "name"> {
  searchTitle?: string;
  badge?: string;
  online: boolean;
  status: string;
  detail: string | null;
  /** Shown in place of the name and actions while renaming. */
  nameForm?: ReactNode;
  actions: ReactNode;
  children?: ReactNode;
}
export type ServerTargetInput = { ok: true; target: SshServerTarget } | { ok: false; message: string };

export interface CloneOnComputerOptions {
  send(request: WorkspacesRequest): Promise<WorkspacesResponse>;
  repository: string;
  parentPath: string;
  /** Aborting asks the computer to stop; the clone still ends in its own answer. */
  signal: AbortSignal;
  onProgress(detail: string): void;
  wait(delayMs: number): Promise<void>;
}
export type AddWorkspaceSource = "folder" | "clone";
export interface AddRemoteWorkspaceState {
  source: AddWorkspaceSource;
  chooseSource(source: AddWorkspaceSource): void;
  repository: string;
  setRepository(repository: string): void;
  browser: FolderBrowserState;
  /** What is happening while a workspace is being added; null otherwise. */
  progress: string | null;
  error: string | null;
  cancelling: boolean;
  addFolder(path: string): Promise<void>;
  cloneInto(parentPath: string): Promise<void>;
  cancelClone(): void;
}
export interface AddRemoteWorkspaceDialogProps { computer: Pick<RemoteRuntime, "runtimeId" | "name">; onClose(): void }
export interface ComputerWorkspaceDialogProps {
  open: boolean;
  onOpenChange(open: boolean): void;
  /** Returns to the other ways of adding a project. */
  onBack(): void;
}
