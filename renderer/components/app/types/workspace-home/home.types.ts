import type { ItemComputer } from "../remoteRuntimes.types";
import type { NativeWorkspace } from "@shared/types/personalization/workspaces.types";
import type { ThreadNavigationRow } from "../thread-workspace/ports.types";
import type { WorkspaceToolId, WorkspaceToolItem } from "../workspaceNavigation.types";
import type { ReactNode } from "react";
import type { ProjectSummary } from "@shared/appTypes";
import type { SshWorkspaceLocation } from "@shared/types/workspace.types";
import type { AttentionToastsState } from "../attentionToasts.types";

export interface RemoteWorkspaceHomeProps { project: ProjectSummary; location: SshWorkspaceLocation; }

export interface WorkspaceHomeCommandsProps { projectId: string; }

/** A workspace's threads split by the next thing the user would do with them. */
/** A thread on the global home, which lists every computer's together. Thread IDs can repeat between computers; `key` cannot. */
export interface HomeThreadRow extends ThreadNavigationRow {
  key: string;
  /** Null for this computer. */
  computer: ItemComputer | null;
  workspaceName?: string;
  providerLabel?: string;
}
export interface HomeActivity {
  /** Waiting on an approval, an answer, or a look at a failed or unconfirmed run. */
  needsYou: ThreadNavigationRow[];
  /** Running or queued, nothing to do yet. */
  inProgress: ThreadNavigationRow[];
  /** Everything else that is not settled, newest first. */
  recent: ThreadNavigationRow[];
  total: number;
  /** Threads the home leaves to the sidebar: settled ones and those past a section's cap. */
  hidden: number;
  unread: number;
}

export interface WorkspaceHomeProps {
  /** Self-loading slots: the header's branch status, and the side column's commands and tasks. */
  branchStatus?: ReactNode;
  commands?: ReactNode;
  tasks?: ReactNode;
  /** Requests waiting in this workspace's threads, answerable on the home. */
  requests: AttentionToastsState;
  workspace: NativeWorkspace | null;
  activity: HomeActivity;
  providerLabels: ReadonlyMap<string, string>;
  loading: boolean;
  error: string | null;
  /** Opens a new draft, with the text ready to send when given. */
  onNewThread(text?: string): void;
  onOpenThread(row: ThreadNavigationRow): void;
  onRetry(): void;
  onOpenTool: ((tool: WorkspaceToolId) => void) | null;
}

export type WorkspaceHomeActivityProps = Pick<WorkspaceHomeProps, "workspace" | "activity" | "requests" | "providerLabels" | "loading" | "error" | "onOpenThread" | "onRetry">;

export interface WorkspaceHomeThreadSectionProps {
  id: string;
  title: string;
  rows: readonly ThreadNavigationRow[];
  providerLabels: ReadonlyMap<string, string>;
  now: number;
  tone?: "attention";
  /** Rows shown above the threads, such as answerable requests, and how many they are. */
  leading?: { node: ReactNode; count: number };
  onOpenThread(row: ThreadNavigationRow): void;
}

export interface WorkspaceHomeThreadRowProps {
  /** The computer the thread is on, when that is not this one. */
  computer?: ItemComputer | null;
  row: ThreadNavigationRow;
  providerLabel?: string;
  workspaceName?: string;
  now: number;
  /** Position in its section, staggering the rows as they rise in. */
  order: number;
  onOpen(row: ThreadNavigationRow): void;
}

export interface WorkspaceHomeComposerProps {
  disabled: boolean;
  onStart(text?: string): void;
}

export interface WorkspaceHomeToolsProps {
  onOpenTool(tool: WorkspaceToolId): void;
  /** The shell project whose rail pins the grid marks; null shows every tool unmarked. */
  projectId: string | null;
  git: boolean;
}

export interface WorkspaceHomePinnedToolsProps extends Omit<WorkspaceHomeToolsProps, "projectId"> {
  projectId: string;
}

export interface WorkspaceHomeToolGridProps {
  tools: readonly WorkspaceToolItem[];
  pins: readonly WorkspaceToolId[];
  onOpenTool(tool: WorkspaceToolId): void;
  onTogglePin: ((tool: WorkspaceToolId) => void) | null;
}

export interface WorkspaceHomeHeadingProps {
  id: string;
  children: ReactNode;
  count?: number;
  tone?: "attention";
  /** Sits at the end of the heading row, such as a link to the full list. */
  action?: ReactNode;
}

export interface NoWorkspaceHomeItem {
  id: string;
  name: string;
  rootPath: string;
  pinned?: boolean;
  recentIndex?: number;
}

export interface NoWorkspaceHomeProps {
  workspaces: readonly NoWorkspaceHomeItem[];
  recentWorkspaces: readonly NoWorkspaceHomeItem[];
  onOpenWorkspace(projectId: string): void;
  onOpenRecent(rootPath: string): void;
  onAddWorkspace(): void;
  onConnect?: () => void;
  calendarWorkspaceId: string | null;
}

export type GlobalHomeTab = "triage" | "activity";

export interface GlobalActivityProps {
  children: ReactNode;
  onConnect?: () => void;
  calendarWorkspaceId: string | null;
}

export interface HomeOrganizationCardProps {
  now: number;
}
