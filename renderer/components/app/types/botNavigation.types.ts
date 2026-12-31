import type { ReactNode } from "react";
import type { BotPlaceProps } from "./botList.types";
import type { BotAvatar, BotDefinition, BotOrigin, BotTemplate, EffectiveBot, GroupRequest } from "@shared/types/bots/bots.types";
import type { NativeWorkspace } from "@shared/types/personalization/workspaces.types";
import type { BotAvatarState } from "@shared/types/bots/avatar.types";
import type { ThreadNavigationRow } from "./thread-workspace/ports.types";

export interface BotModelLabelProps { model: string | null; source?: "Chat model" | "Active model" | "Thread model"; }
export interface BotNavigationOptions { noraModel?: string | null; unreadDirectBots?: ReadonlyMap<string, number>; }

/** One entry in Bots mode: the built-in Nora assistant (no avatar, app icon) or a configured bot. */
export interface BotNavigationItem {
  id: string;
  name: string;
  role: string;
  /** Null for Nora, which keeps the app's own mark rather than a blob. */
  avatar: BotAvatar | null;
  /** Configured chat model. Null leaves model selection to the runtime. */
  model: string | null;
  origin: BotOrigin | "built-in";
  /** Unsettled threads in this workspace, most recent first. */
  threads: readonly ThreadNavigationRow[];
  /** The most urgent state across those threads. */
  state: BotAvatarState;
  /** Number of unread direct messages waiting from this bot; 0 when read. */
  unreadCount: number;
}
export interface BotNavigationGroup { id: "built-in" | "workspace" | "global"; label: string | null; items: readonly BotNavigationItem[]; }
export interface BotNavigationRowProps {
  item: BotNavigationItem;
  /** Its computer and workspace, where the list around it does not say. */
  place?: BotPlaceProps;
  /** Its computer cannot be reached, so what is shown is the last known. */
  dimmed?: boolean;
  expanded: boolean;
  now: number;
  onToggle(): void;
  onStart(): void;
  onOpen(row: ThreadNavigationRow): void;
  onTogglePin(row: ThreadNavigationRow): void;
  onSetSettled?(row: ThreadNavigationRow, settled: boolean): void;
  onShowAllThreads(): void;
  /** Opens the info panel (for Nora: its threads and notes). */
  onShowInfo?(): void;
  /** Opens the bot editor; absent for Nora. */
  onEdit?(): void;
  /** Asks to delete the bot; absent for Nora. */
  onDelete?(): void;
}
export interface BotRowContextMenuProps extends Pick<BotNavigationRowProps, "expanded" | "onToggle" | "onStart" | "onShowInfo" | "onEdit" | "onDelete"> {
  children: ReactNode;
  name: string;
  hasThreads: boolean;
}
/** Everything the info panel shows: a configured bot's definition and groups, or Nora, which has only its threads and notes. */
export type BotInfo = {
  kind: "bot";
  item: BotNavigationItem;
  bot: EffectiveBot;
  /** Provider label for the bot's model, e.g. "Claude"; the raw kind when the provider is not installed. */
  provider: string;
  /** Group chats in this workspace the bot is a member of, most recent first. */
  groups: readonly ThreadNavigationRow[];
} | { kind: "nora"; item: BotNavigationItem };
export interface BotInfoPanelProps {
  info: BotInfo;
  workspace: NativeWorkspace | null;
  workspaces: readonly NativeWorkspace[];
  now: number;
  onStart(): void;
  onOpen(row: ThreadNavigationRow): void;
  /** Opens a thread by id, or null when it is not listed in this window (for routine runs). */
  openerFor(conversationId: string): (() => void) | null;
  onTogglePin(row: ThreadNavigationRow): void;
  /** Edit and Delete apply to configured bots only; Nora's panel has neither. */
  onEdit(): void;
  onDelete(): void;
  onClose(): void;
}
/** Opens the shared bot info panel, or the editor and delete confirmation it offers, from any surface; ids may be Nora's. */
export interface BotInfoActions {
  show(botId: string): void;
  edit(botId: string): void;
  remove(botId: string): void;
}
export interface BotInfoProviderProps {
  children: ReactNode;
  /** The workspace whose bots it shows; the focused one when left out. */
  workspaceId?: string | null;
  /** Runs before something opened from the panel comes on screen; by default closes the tool in front of it. */
  onNavigate?(): void;
}
/** Wraps a bot's face or name so a click opens its info panel; renders the children as they are where no panel host is mounted. */
export interface BotInfoTriggerProps { botId: string; name: string; className?: string; children: ReactNode; }
/** A workspace's effective bots and its thread rows (with the work-thread visibility choice applied), shared by every Bots surface. */
export interface WorkspaceBotRoster {
  noraModel: string | null;
  bots: readonly EffectiveBot[];
  rows: readonly ThreadNavigationRow[];
}
export interface DeleteBotDialogProps { bot: BotDefinition; onClose(): void; }
export interface BotInfoSectionProps { title: string; children: ReactNode; }
/** Which edge of the window the strip sits on; it follows the workspace sidebar when sidebars are swapped. */
export interface SidebarModeStripProps { edge: "left" | "right"; }
export interface NewGroupDialogProps {
  bots: readonly EffectiveBot[];
  workspaceName: string | null;
  onCreate(group: GroupRequest): void;
  onClose(): void;
}
export interface BotsIntroProps { onNewBot(): void; faces: readonly BotTemplate[]; }

/** A visible thread and the work it spawned, ordered with the parent first. */
export interface BotThreadNode {
  row: ThreadNavigationRow;
  children: readonly BotThreadNode[];
}
export interface BotThreadTreeProps extends Pick<BotNavigationRowProps, "now" | "onOpen" | "onTogglePin" | "onSetSettled"> {
  nodes: readonly BotThreadNode[];
  nested?: boolean;
}

export interface BotThreadTreeRowProps extends Omit<BotThreadTreeProps, "nodes"> {
  node: BotThreadNode;
}

export interface SidebarProjectToolsProps extends SidebarModeStripProps {
  projectId: string;
  git: boolean;
}
