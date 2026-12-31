import { useMemo } from "react";
import { useAppMainCenterContent } from "@/components/app/context/appMainCenterContentContext";
import { useWorkspaceSidebarActions, useWorkspaceSidebarRuntime } from "@/components/app/context/workspaceSidebarContext";
import { useCanonicalAppSnapshot } from "@/components/app/hooks/useAppDomainState";
import { useRemoteRuntimesStore } from "@/components/app/hooks/useRemoteRuntimes";
import { useOptionalSessionCenterPorts } from "@/components/app/hooks/useSessionCenterPorts";
import { useWorkspaceSidebarPorts } from "@/components/app/hooks/useWorkspaceSidebarPorts";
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
  const { preferences, closeGlobalHome } = useWorkspaceNavigation();
  const { close: leaveRemote } = useRemoteRuntimesStore();
  const { onOpenIntegrationsSettings } = useWorkspaceSidebarPorts();
  // Connector setup lives with the workspace session; without one, fall back to the integrations settings.
  const onConnect = useOptionalSessionCenterPorts()?.onOpenConnectorSettings ?? onOpenIntegrationsSettings;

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
      .map((project, recentIndex) => ({ ...project, recentIndex }))
      .filter((project) => !knownRoots.has(project.rootPath))
      .slice(0, 5)
      .map((project) => ({
        id: project.rootPath,
        recentIndex: project.recentIndex,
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
        onOpenWorkspace={(projectId) => { leaveRemote(); closeGlobalHome(); actions.onFocusWorkspace(projectId); }}
        onOpenRecent={(rootPath) => { leaveRemote(); closeGlobalHome(); onSelectRecent(rootPath); }}
        onConnect={onConnect ?? undefined}
        onAddWorkspace={onChooseProject}
        calendarWorkspaceId={snapshot.project?.id ?? workspaces[0]?.id ?? null}
      />
    </div>
  );
}
