import type { LucideIcon } from "lucide-react";
import type { KeybindingCommandId } from "@shared/types/keybindings/keybindings.types";
import type { StatusBarEntry } from "@/components/app/types";
import type { TitleBarProps } from "@/components/app/types/chromeDialog.types";
import type { UpdateIndicators } from "@/components/app/types/updateIndicators.types";
import type { AgentCatalogEntry, ToolUsageInfo } from "@shared/appTypes";

export interface AppToolAction {
  label: string;
  icon: LucideIcon;
  run?: () => void;
  commandId?: KeybindingCommandId;
}

export type AppToolsProps = Pick<TitleBarProps,
  "resolvedTheme" | "onToggleTheme" | "onOpenSettings" | "onOpenKeyboardShortcuts" | "onOpenAbout" |
  "onSubmitIssue" | "onOpenStartupDependencies" | "onOpenResourceMonitor" | "onOpenOnboarding"
> & { collapsed?: boolean; settingsActive?: boolean; onOpenHomeTerminal?(): void; };

export interface WorkspaceStatusInput {
  entries: StatusBarEntry[];
  tools: AgentCatalogEntry[];
  activeWorkspaceBranch?: string | null;
  activeWorkspaceWorktreeName?: string | null;
  onInstallTool(toolId: string): Promise<void> | void;
  onSwitchToolAccount(toolId: string): Promise<void> | void;
}

export interface WorkspaceUtilitiesInput {
  status: WorkspaceStatusInput;
  appTools: AppToolsProps;
  updates: UpdateIndicators;
}

export interface WorkspaceUtilitiesProps { collapsed: boolean; }
export type WorkspaceUtilitiesViewProps = WorkspaceUtilitiesProps & WorkspaceUtilitiesInput;
export type ModelUsageInput = Pick<WorkspaceStatusInput, "tools" | "onInstallTool" | "onSwitchToolAccount">;
export interface UtilityPanelProps { onClose(): void; }
export interface UsageDetailsProps {
  tool: AgentCatalogEntry;
  usageInfo: ToolUsageInfo | null;
  isUsageLoading: boolean;
  isActionLoading: boolean;
  error: string | null;
  onInstall(): void;
  onSwitchAccount(refreshUsage: boolean): void;
  onRefresh(): void;
}
export interface ActivityNoticeProps { entries: StatusBarEntry[]; }
