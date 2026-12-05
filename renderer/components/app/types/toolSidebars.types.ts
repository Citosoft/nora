import type { ForgeWorkItemKind, WorkspaceSummary } from "@shared/appTypes";
import type { WorkspaceToolId } from "./workspaceNavigation.types";

export interface WorkspaceToolSidebarBaseProps {
  workspace: WorkspaceSummary;
  query: string;
  collapsed: boolean;
}

export interface WorkspaceToolSidebarProps extends WorkspaceToolSidebarBaseProps {
  tool: WorkspaceToolId;
}

export interface ForgeItemsSidebarProps extends WorkspaceToolSidebarBaseProps {
  kind: ForgeWorkItemKind;
}

export interface TasksSidebarProps {
  projectId: string;
  query: string;
  collapsed: boolean;
}

export interface WorkflowsSidebarProps {
  projectId: string;
  query: string;
  collapsed: boolean;
}

export interface LibrarySidebarProps {
  projectId: string;
  collapsed: boolean;
}

export interface SidebarSearchConfig {
  visible: boolean;
  placeholder: string;
  ariaLabel: string;
}

export interface FilesSidebarProps {
  collapsed: boolean;
}
