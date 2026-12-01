import type { WorkspaceSessionTab } from "@/components/app/types/workflow.types";
import type { SidebarMode, WorkspaceToolId } from "@/components/app/types/workspaceNavigation.types";
import type { ReactNode } from "react";

export type TitleBarTabMode = "threads" | "bots" | "terminals" | "browser" | "documents" | "tasks" | "issues" | "merge-requests";

export type TitleBarTabStripProps = {
  tabs: WorkspaceSessionTab[];
  activeTabId: string | null;
  ariaLabel?: string;
  onSelect: (tab: WorkspaceSessionTab) => void;
  onClose: (tab: WorkspaceSessionTab) => void;
  onCloseMany: (tabs: WorkspaceSessionTab[]) => void;
  /** Compact leading control rendered before the tabs (such as the tab-mode toggle). */
  leadingAction?: ReactNode;
  /** Optional mode-specific context menu items rendered before the standard close actions. */
  renderTabContextMenuPrefix?: (tab: WorkspaceSessionTab) => ReactNode;
  /** Primary add control rendered directly after the tabs (and overflow button). */
  addAction?: ReactNode;
  /** Mode-specific utility controls pinned to the right edge of the title-bar strip. */
  endActions?: ReactNode;
  /** When true (default), portals the strip into the title bar's tab slot. */
  portal?: boolean;
};

export type TitleBarTabModeToggleProps = {
  activeMode: TitleBarTabMode | null;
  counts: Readonly<Record<TitleBarTabMode, number>>;
  onSelect: (mode: TitleBarTabMode) => void;
};

export type WorkspaceTitleBarTabsProps = {
  obscured: boolean;
  shouldShowProjectSelectorScreen: boolean;
};

export type TitleBarTabAddActionProps = {
  mode: TitleBarTabMode | null;
  onCreateThread: () => void;
  onCreateTerminalFromDefaults: () => void;
  onCreateTerminal: () => void;
  onCreateBrowser: () => void;
  onCreateNote: () => void;
  onCreateSpec: () => void;
  onCreateTask: () => void;
  isCreatingNote: boolean;
  isCreatingSpec: boolean;
  isCreatingTask: boolean;
  terminalLaunchMenuItems: ReactNode;
};

export type ActiveTabStripCommands = {
  focusAdjacent: (direction: -1 | 1) => void;
  closeActive: () => void;
};

export type SessionTabStripMode = "threads" | "bots" | null;

export type ResolveSessionTabStripModeInput = {
  paneActive: boolean;
  sidebarMode: SidebarMode;
  hasActiveSessionItem: boolean;
  activeIsBotChat?: boolean;
};

export type ResolveNaturalTabStripModeInput = {
  hasActiveWorkspace: boolean;
  obscured: boolean;
  routeTool: WorkspaceToolId | null;
  sidebarMode: SidebarMode;
  hasActiveSessionItem: boolean;
  activeIsBotChat?: boolean;
};

export type UseActiveTabStripCommandsArgs = {
  active: boolean;
  tabs: WorkspaceSessionTab[];
  activeTabId: string | null;
  onSelect: (tab: WorkspaceSessionTab) => void;
  onClose: (tab: WorkspaceSessionTab) => void;
};
