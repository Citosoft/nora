import type { ProviderConnectionKind } from "@shared/types/provider/account.types";
import type { ProviderBinding } from "@shared/types/conversation/contracts.types";
import type { ReactNode } from "react";
import type { AppState, ForgeBranchPullRequestStatus } from "@shared/appTypes";
import type { WorkspaceAvatarIdentity } from "@/components/app/types/workspaceAvatar.types";
import type { ThreadListRow } from "./list.types";

export type ThreadGrouping = "none" | "workspace" | "activity" | "source" | "provider";
/** Whether group members' own threads (where each bot does its work) are listed beside the group chat. */
export type WorkThreadVisibility = "visible" | "hidden";
/** `compact` fits section headings such as the Bots sidebar's Groups heading. */
export interface WorkThreadsToggleProps { compact?: boolean; }
export interface WorkThreadVisibilityControl { visibility: WorkThreadVisibility; setVisibility(visibility: WorkThreadVisibility): void; }
export interface ThreadNavigationGroup {
  id: string;
  label: string | null;
  workspace: WorkspaceAvatarIdentity | null;
  providerConnection?: ProviderConnectionKind;
  providerKind?: ProviderBinding["kind"] | null;
  rows: readonly ThreadListRow[];
}

export interface NativeShellNavigationInput {
  projectId: string | null;
  focusWorkspace(projectId: string): Promise<AppState | null>;
  showThread(): void;
  onError(cause: unknown): void;
}

export type ThreadShellNavigation =
  | { kind: "unchanged" }
  | { kind: "reveal"; projectId: string | null };

export type ThreadNavigationScope =
  | { kind: "all"; workspaceId: null; showWorkspaces: true }
  | { kind: "workspace"; workspaceId: string; showWorkspaces: false }
  | { kind: "none"; workspaceId: null; showWorkspaces: false };

export interface ThreadGroupRowsProps { group: ThreadNavigationGroup; expanded: boolean; onToggle(): void; renderRow(row: ThreadListRow): ReactNode; }
export interface ThreadGroupShowMoreProps { hidden: number; expanded: boolean; label: string | null; onToggle(): void; }
export interface ThreadGroupHeaderProps { group: ThreadNavigationGroup; collapsed: boolean; onToggle(): void; }
/** Settled threads collapsed at the foot of the thread list, rendered with the list's own row renderer. */
export interface SettledThreadsSectionProps { rows: readonly ThreadListRow[]; expanded: boolean; onExpandedChange(expanded: boolean): void; renderRow(row: ThreadListRow): ReactNode; }

export type CollapsedThreadSectionId = "pinned" | "active" | "recent";
export interface CollapsedThreadSection {
  id: CollapsedThreadSectionId;
  rows: ThreadListRow[];
}
export interface CollapsedThreadSelection {
  sections: CollapsedThreadSection[];
  visibleCount: number;
  hiddenCount: number;
}

export interface CollapsedThreadListProps {
  selection: CollapsedThreadSelection;
  showWorkspaces: boolean;
  workspaces: ReadonlyMap<string, WorkspaceAvatarIdentity>;
  providerLabels: ReadonlyMap<string, string>;
  requests: Readonly<Record<string, ForgeBranchPullRequestStatus | null>>;
  loading: boolean;
  onOpen(row: ThreadListRow): void;
  onSetSettled(row: ThreadListRow, settled: boolean): void;
  onRename(row: ThreadListRow, title: string): Promise<void>;
  onDiscardDraft(row: ThreadListRow): void;
  onExpandSidebar?(): void;
}
