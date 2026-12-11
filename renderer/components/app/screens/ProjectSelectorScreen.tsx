import { useMemo } from "react";
import { useAppMainCenterContent } from "@/components/app/context/appMainCenterContentContext";
import { useWorkspaceSidebarActions, useWorkspaceSidebarRuntime } from "@/components/app/context/workspaceSidebarContext";
import { useCanonicalAppSnapshot } from "@/components/app/hooks/useAppDomainState";
import { useWorkspaceNavigation } from "@/components/app/hooks/useWorkspaceNavigation";
import { buildWorkspaceGroups } from "@/components/app/logic/workspaceGroups";
import { NoWorkspaceHome } from "@/components/app/panels/workspace-home/NoWorkspaceHome";
import type { NoWorkspaceHomeItem } from "@/components/app/types/workspace-home/home.types";

export function ProjectSelectorScreen() {
  const snapshot = useCanonicalAppSnapshot();
  const { projectSelectorScreenProps } = useAppMainCenterContent();
  const { onChooseProject, onSelectRecent } = projectSelectorScreenProps;
  const actions = useWorkspaceSidebarActions();
  const { removingWorkspaceRoots } = useWorkspaceSidebarRuntime();
  const { preferences } = useWorkspaceNavigation();

  const workspaces = useMemo<NoWorkspaceHomeItem[]>(() => {
    const groups = buildWorkspaceGroups(snapshot, new Set(removingWorkspaceRoots));
    const pinned = new Set(preferences.pinnedWorkspaceIds);
    return groups
      .slice()
      .sort((a, b) => Number(pinned.has(b.project.id)) - Number(pinned.has(a.project.id)))
      .map((entry) => ({
        id: entry.project.id,
        name: entry.project.name,
        rootPath: entry.project.rootPath,
        pinned: pinned.has(entry.project.id)
      }));
  }, [snapshot, removingWorkspaceRoots, preferences.pinnedWorkspaceIds]);

  const recentWorkspaces = useMemo<NoWorkspaceHomeItem[]>(() => {
    const knownRoots = new Set(workspaces.map((entry) => entry.rootPath));
    return (snapshot?.recentProjects ?? [])
      .filter((project) => !knownRoots.has(project.rootPath))
      .slice(0, 5)
      .map((project) => ({
        id: project.rootPath,
        name: project.name,
        rootPath: project.rootPath
      }));
  }, [snapshot?.recentProjects, workspaces]);

  if (!snapshot) {
    return null;
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-background">
      <NoWorkspaceHome
        workspaces={workspaces}
        recentWorkspaces={recentWorkspaces}
        onOpenWorkspace={actions.onFocusWorkspace}
        onOpenRecent={onSelectRecent}
        onAddWorkspace={onChooseProject}
      />
    </div>
  );
}
