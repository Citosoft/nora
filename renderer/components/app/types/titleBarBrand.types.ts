import type { NativeBoot } from "@shared/ipc/types/personalizationGateway.types";
import type { ThreadWorkspaceSnapshot, ThreadWorkspaceStore } from "@/components/app/types/thread-workspace/state.types";
import type { SidebarMode } from "@/components/app/types/workspaceNavigation.types";

export type TitleBarBrandAlignment = {
  /** Centers the brand icon inside a slot matching the left side rail width on Linux and Windows. */
  alignToSideRail: boolean;
  /** Width (px) of the rail-aligned leading slot when `alignToSideRail` is true. */
  slotWidth: number | null;
};

export type TitleBarBrandButtonProps = {
  active?: boolean;
  onOpenAssistantChat?: () => void;
};

export type AssistantChatVisibilityInput = {
  threadState: Pick<ThreadWorkspaceSnapshot, "layout" | "summaries">;
  settingsOpen: boolean;
  routeOpen: boolean;
  globalHomeOpen: boolean;
  sidebarMode: SidebarMode;
};

export type OpenAssistantChatDeps = {
  store: Pick<ThreadWorkspaceStore, "snapshot" | "openDirect">;
  activeProjectId: string | null;
  settingsOpen: boolean;
  closeSettingsPage: () => void;
  closeTool: () => void;
  setSidebarModeBots: () => void;
  onError?: (message: string) => void;
};

export type UseOpenAssistantChatArgs = {
  settingsOpen: boolean;
  closeSettingsPage: () => void;
  onError?: (message: string) => void;
};

export type UseOpenAssistantChatResult = {
  openAssistantChat: () => void;
  assistantChatActive: boolean;
};

export type AssistantChatWorkspaceSource = Pick<NativeBoot, "environmentId" | "workspaces">;
