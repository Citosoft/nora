import type { ComputerSidebarMode } from "@/components/app/types/remoteRuntimes.types";
import type { ProviderConnectionKind } from "@shared/types/provider/account.types";
import type { ThreadListRow, ThreadSourceFilter, ThreadSort } from "./list.types";
import type { ForgeBranchPullRequestStatus } from "@shared/appTypes";
import type { ReactNode } from "react";
import type { ConversationRun, ProviderBinding } from "@shared/types/conversation/contracts.types";
import type { BotSnapshot, GroupMember } from "@shared/types/bots/bots.types";
import type { NativeWorkspace } from "@shared/types/personalization/workspaces.types";
import type { ThreadDocument, ThreadWorkspaceStore, ThreadWorkspaceSnapshot } from "./state.types";
import type { ThreadGrouping } from "./navigation.types";
import type { ExternalDiscoveryStore } from "@/components/app/types/externalSessions.types";
import type { WorkspaceAvatarIdentity } from "@/components/app/types/workspaceAvatar.types";

export type ThreadNavigationFilter = "all" | "active" | "attention" | "settled";
export type ThreadNavigationStatus = "Queued" | "Starting" | "Working" | "Needs approval" | "Needs input" | "Stopping"
  | "Completed" | "Failed" | "Interrupted" | "Outcome unconfirmed" | "Delivery unconfirmed" | "Draft" | "Queue paused" | "Ready" | "Settled";
export interface ThreadRowDisclosure {
  expanded: boolean;
  controls: string;
  onToggle(): void;
}
export interface ThreadRowProps {
  disclosure?: ThreadRowDisclosure;
  /** Optional surface-specific identity in place of the default bot or provider icon. */
  leadingIcon?: ReactNode;
  row: ThreadListRow;
  now?: number;
  workspace: WorkspaceAvatarIdentity | null;
  request: ForgeBranchPullRequestStatus | null;
  onOpen(row: ThreadListRow): void;
  onTogglePin(row: ThreadListRow): void;
  onSetSettled?(row: ThreadListRow, settled: boolean): void;
  /** Offered for stored threads only; rejects with a message the rename dialog shows. */
  onRename?(row: ThreadListRow, title: string): Promise<void>;
  /** Offered for drafts only. */
  onDiscardDraft?(row: ThreadListRow): void;
}
export interface ThreadStatusIconProps { row: Pick<ThreadNavigationRow, "status" | "working" | "unread">; }
/** A descendant thread waiting on the user, surfaced on its visible ancestor's row. */
export interface WaitingThread { conversationId: string; name: string; }
export interface ThreadNavigationRow {
  providerConnection?: ProviderConnectionKind;
  /** Owning thread, when this work was spawned from another conversation. */
  parentId?: string | null;
  target: { kind: "draft"; documentId: string } | { kind: "thread"; conversationId: string };
  id: string;
  title: string;
  workspaceId: string;
  providerKind: ProviderBinding["kind"] | null;
  /** Bound model identifier, absent when the source does not report a model. */
  model?: string | null;
  /** The bot the thread runs as, shown in place of the provider icon. */
  bot?: Pick<BotSnapshot, "botId" | "name" | "avatar"> | null;
  /** Members of a group chat, shown as stacked avatars. */
  group?: readonly Pick<GroupMember, "botId" | "name" | "avatar">[] | null;
  /** A bot working for this thread that is waiting for an approval or answer. */
  waitingOn?: WaitingThread | null;
  /** A group member's own thread, where it does the work behind its replies in the group. */
  workThread?: boolean;
  origin?: "cli" | "desktop";
  status: ThreadNavigationStatus;
  active: boolean;
  working: boolean;
  unread: boolean;
  attention: boolean;
  pinned: boolean;
  selected: boolean;
  hasDraft: boolean;
  queuedCount: number;
  settled?: boolean;
  updatedAt: string;
}
export interface ThreadNavigationPorts {
  /** Sessions found outside Nora, scanned once per window and on explicit refresh. */
  externalSessions: ExternalDiscoveryStore;
  resumeExternal: ThreadWorkspaceStore["resumeExternal"];
  pinExternal: ThreadWorkspaceStore["pinExternal"];
  setSettled: ThreadWorkspaceStore["setSettled"];
  renameThread: ThreadWorkspaceStore["renameThread"];
  discardDraft: ThreadWorkspaceStore["discardDraft"];
  state: ThreadWorkspaceSnapshot;
  focusWorkspace(workspaceId: string): void;
  showHome(): void;
  openDraft(workspaceId: string, text?: string, botId?: string): void;
  openRow(row: ThreadNavigationRow): void;
  togglePin(conversationId: string): void;
  refresh(): void;
  setThreadVisible(visible: boolean): void;
}
export interface ThreadCenterPorts { state: ThreadWorkspaceSnapshot; store: ThreadWorkspaceStore; userDisplayName: string; }
export interface ThreadTabsPorts {
  documents: readonly ThreadDocument[];
  titles: Readonly<Record<string, string>>;
  activeId: string | null;
  focus(id: string): void;
  close(id: string): void;
}
export interface ThreadWorkspaceCompositionProps { store: ThreadWorkspaceStore; children: ReactNode; }
export interface ThreadWorkspaceCenterProps {
  /** The view on screen for another computer, whose threads have no navigation of their own; this computer's navigation decides otherwise. */
  remoteMode?: ComputerSidebarMode;
}
export interface LeaveBotChatActions { focus(documentId: string): void; showHome(): void }
export interface ThreadViewContentProps { documentId: string; }
export interface ThreadCheckoutPickerProps {
  /** The registered workspace, whose primary checkout and worktrees are the choices. */
  workspace: NativeWorkspace;
  selectedCheckoutId: string;
  disabled: boolean;
  /** Null returns to the primary checkout. */
  onSelect(checkoutId: string | null): void;
  onCreateWorktree: ((branch: string, baseRef: string | null) => Promise<void>) | null;
}
export interface ThreadWorkspacePickerProps {
  workspace: NativeWorkspace;
  workspaces: readonly NativeWorkspace[];
  disabled: boolean;
  onSelect(workspaceId: string): void;
}
export type ThreadRunState = ConversationRun["state"];

export interface ThreadNavigationProps {
  workspaceId?: string | null;
  onNew?(): void;
  query?: string;
  unified?: boolean;
  collapsed?: boolean;
  onExpandSidebar?(): void;
  onNavigate?(): void;
  sort?: ThreadSort;
  onSortChange?(sort: ThreadSort): void;
  sourceFilter?: ThreadSourceFilter;
  onSourceFilterChange?(source: ThreadSourceFilter): void;
  grouping?: ThreadGrouping;
  onGroupingChange?(grouping: ThreadGrouping): void;
}
