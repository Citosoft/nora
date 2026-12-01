import type { ProjectSummary } from "@shared/appTypes";
import { isGitProject } from "@shared/projectVersionControl";
import { availableWorkspaceTools } from "@/components/app/logic/workspace-navigation/tools";
import type { SidebarMode, WorkspaceSidebarView, WorkspaceToolRoute } from "@/components/app/types/workspaceNavigation.types";

export function resolveWorkspaceToolRoute(route: WorkspaceToolRoute | null, projectId: string | null, project?: ProjectSummary | null): WorkspaceToolRoute | null {
  if (!route || route.projectId !== projectId) return null;
  return project && availableWorkspaceTools(isGitProject(project)).includes(route.tool) ? route : null;
}

export function resolveWorkspaceSidebarView(
  sidebarMode: SidebarMode,
  route: WorkspaceToolRoute | null,
  activeProjectId: string | null
): WorkspaceSidebarView {
  if (activeProjectId && route?.projectId === activeProjectId) {
    return route.tool;
  }
  return sidebarMode;
}
