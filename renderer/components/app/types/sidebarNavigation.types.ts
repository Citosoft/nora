import type { PointerEvent, ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import type { KeybindingCommandId } from "@shared/types/keybindings/keybindings.types";
import type { RemoteHost } from "./remoteRuntimes.types";
import type { SidebarMode, WorkspaceSidebarView, WorkspaceToolId } from "./workspaceNavigation.types";

export interface SidebarIconButtonProps {
  label: string;
  commandId?: KeybindingCommandId;
  icon: LucideIcon;
  active: boolean;
  /** True while hovering this rail icon is previewing its sidebar over the current view. */
  previewing?: boolean;
  /** A count shown on the icon, such as what in the inbox needs the user; hidden at zero. */
  badge?: number;
  /** Visual tone for the badge pill; defaults to `amber` for waiting requests. */
  badgeTone?: "amber" | "red";
  /** Noun used in the accessible label when `badge > 0`; defaults to `"waiting"`. */
  badgeLabel?: string;
  draggable?: boolean;
  disabled?: boolean;
  /** Tooltip shown when `disabled` is true, explaining why the section cannot be opened yet. */
  disabledReason?: string;
  onPointerEnter?: (event: PointerEvent<HTMLButtonElement>) => void;
  onSelect(): void;
}

/** A rail mode or workspace tool temporarily previewed in the sidebar on pointer hover. */
export type SidebarHoverPreviewTarget =
  | { kind: "sidebar-mode"; mode: Exclude<SidebarMode, "mobile"> }
  | { kind: "workspace-tool"; projectId: string; tool: WorkspaceToolId };

export interface SidebarHoverPreviewContextValue {
  /** Active hover-preview target, or null when showing the committed sidebar view. */
  preview: SidebarHoverPreviewTarget | null;
  /** Resolved sidebar view for the current hover preview, or null if none applies. */
  previewView: WorkspaceSidebarView | null;
  /** Schedules or switches the hover preview to a rail target. */
  hoverTarget(target: SidebarHoverPreviewTarget): void;
  /** Cancels any pending close timer while the pointer rests on the rail or preview panel. */
  keepOpen(): void;
  /** Schedules dismissal after leaving the rail or preview panel. */
  scheduleClose(): void;
  /** Immediately clears any active or pending hover preview. */
  clearPreview(): void;
}

export interface SidebarHoverPreviewProviderProps {
  children: ReactNode;
}

export interface SidebarHoverPreviewOverlayProps {
  edge: "left" | "right";
  width: number;
  isSidebarCollapsed: boolean;
}

export interface WorkspaceSidebarProps {
  /** When set, renders this mode/tool in expanded layout as a hover preview without altering navigation state. */
  previewView?: WorkspaceSidebarView;
}

export interface SidebarThreadsProps {
  /** The computer the workspace is on, when that is not this one. */
  remote: RemoteHost | null;
  workspaceId: string | null;
  query: string;
  collapsed: boolean;
  onExpandSidebar?(): void;
  onNavigate?(): void;
}

export interface SidebarBotsProps extends Pick<SidebarThreadsProps, "remote"> {
  /** This computer's workspace, or null when it is not registered for threads. */
  workspaceId: string | null;
  query: string;
  collapsed: boolean;
  /** Counts the times New bot was chosen, so each opens a fresh editor; 0 while it is closed. */
  newBot: number;
  onNewBotClose(): void;
}

export interface WorkspaceSidebarCellProps {
  edge: "left" | "right";
  isWorkspaceSidebarCollapsed: boolean;
  isWorkspaceSidebarSettledCollapsed: boolean;
  workspaceSidebarWidth: number;
  onStartWorkspaceSidebarResize: (event: PointerEvent<HTMLDivElement>) => void;
}

/** One DOM text node tracked during a sidebar hover-preview character scramble. */
export interface SidebarScrambleTextNode {
  node: Text;
  original: string;
  lastWritten: string;
  seed: number;
  staggerRatio: number;
}
