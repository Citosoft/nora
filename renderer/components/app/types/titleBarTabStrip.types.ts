import type { ButtonProps } from "@/components/ui/button";
import type { WorkspaceSessionTab } from "@/components/app/types/workflow.types";
import type { SidebarMode, WorkspaceToolId } from "@/components/app/types/workspaceNavigation.types";
import type { ReactNode } from "react";

export type TitleBarTabMode = "threads" | "bots" | "terminals" | "browser" | "files" | "documents" | "tasks" | "issues" | "merge-requests";

export type TabbedWorkspaceToolId = Exclude<TitleBarTabMode, "threads" | "bots">;

export type TitleBarTabModeTarget =
  | { kind: "sidebar-mode"; sidebarMode: "threads" | "bots" }
  | { kind: "workspace-tool"; tool: TabbedWorkspaceToolId };

export type TabModeRecencyMap = Readonly<Partial<Record<TitleBarTabMode, readonly string[]>>>;

export type ActiveTabIdsByMode = Readonly<Record<TitleBarTabMode, string | null>>;

export type UseTabModeRecencyArgs = {
  projectId: string | null;
  activeMode: TitleBarTabMode | null;
  activeTabId: string | null;
  activeTabIdsByMode: ActiveTabIdsByMode;
};

export type UseTabModeRecencyResult = {
  getRecentTabIds: (mode: TitleBarTabMode) => readonly string[] | undefined;
  recordSelection: (mode: TitleBarTabMode, tabId: string) => void;
};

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
  availableModes?: readonly TitleBarTabMode[];
  counts: Readonly<Record<TitleBarTabMode, number>>;
  onSelect: (mode: TitleBarTabMode) => void;
};

export type WorkspaceTitleBarTabsProps = {
  obscured: boolean;
  shouldShowProjectSelectorScreen: boolean;
};

export type TitleBarAddButtonProps = Omit<ButtonProps, "variant" | "size" | "className" | "children">;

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
  focusByIndex: (index: number) => void;
  closeActive: () => void;
  navigateBack: () => void;
  navigateForward: () => void;
  reopenClosed: () => void;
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
  navigateBack: (() => void) | null;
  navigateForward: (() => void) | null;
  active: boolean;
  tabs: WorkspaceSessionTab[];
  activeTabId: string | null;
  onSelect: (tab: WorkspaceSessionTab) => void;
  onClose: (tab: WorkspaceSessionTab) => void;
  onReopenClosed?: () => void;
};
