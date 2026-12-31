import type { InboxView } from "./inbox.types";
import type { BotsHomePage } from "./routineCalendar.types";
import type { TitleBarTabMode } from "./titleBarTabStrip.types";
import type { WorkspaceSessionTab } from "./workflow.types";
import type { SidebarPreferences, WorkspaceToolId } from "./workspaceNavigation.types";

export type TabsByMode = Record<TitleBarTabMode, WorkspaceSessionTab[]>;

export type NavigationVisit =
  | { mode: TitleBarTabMode; id: string }
  | { mode: "tool"; id: WorkspaceToolId }
  | { mode: "obsidian"; id: string | null }
  | { mode: "home" | "threads-home" | "mobile"; id: null }
  | { mode: "bots-home"; id: BotsHomePage }
  | { mode: "inbox"; id: InboxView }
  | { mode: "apps"; id: string | null };

export interface NavigationView {
  routeTool: WorkspaceToolId | null;
  activeMode: TitleBarTabMode | null;
  activeTabId: string | null;
  preferences: Pick<SidebarPreferences, "sidebarMode" | "activeAppId" | "inboxView" | "botsHome">;
  globalHome: boolean;
  obsidianPath: string | null | undefined;
}

export type SidebarDestination =
  Pick<SidebarPreferences, "sidebarMode"> & Partial<Pick<SidebarPreferences, "activeAppId" | "inboxView" | "botsHome">>;

export interface NavigationHistoryInput extends NavigationView {
  overlayOpen: boolean;
  projectId: string | null;
  tabsByMode: TabsByMode;
  tools: readonly WorkspaceToolId[];
  focusTab(mode: TitleBarTabMode, tab: WorkspaceSessionTab): void;
  dismissOverlay(): void;
  showForgeList(): void;
}

export interface ClosedTabRecord {
  kind: "native-thread" | "file" | "browser" | "terminal";
  id: string;
  label: string;
  conversationId?: string;
  path?: string;
  url?: string;
}

export interface TabNavigationHistoryState {
  entries: readonly NavigationVisit[];
  index: number;
}
