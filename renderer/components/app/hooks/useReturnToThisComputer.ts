import { useEffect, useRef } from "react";
import { useCanonicalAppSnapshot } from "@/components/app/hooks/useAppDomainState";
import { useRemoteRuntimes, useRemoteRuntimesStore } from "@/components/app/hooks/useRemoteRuntimes";
import { useThreadNavigationPorts } from "@/components/app/hooks/useThreadNavigationPorts";
import { belongsToComputer } from "@/components/app/logic/remote-runtimes/hosts";
import { leavesOtherComputer } from "@/components/app/logic/remote-runtimes/localMoves";
import type { WorkspaceNavigationValue } from "@/components/app/types/workspaceNavigation.types";

/**
 * Keeps another computer's workspace chosen while Inbox, Apps or Home covers it, and brings it back after.
 * A workspace, tool or thread opened on this computer, such as from a notification, takes its place.
 */
export function useReturnToThisComputer({ preferences, globalHomeOpen }: Pick<WorkspaceNavigationValue, "preferences" | "globalHomeOpen">): void {
  const { close, cover, uncover } = useRemoteRuntimesStore();
  const { selectedId, activeId } = useRemoteRuntimes();
  const { state } = useThreadNavigationPorts();
  const projectId = useCanonicalAppSnapshot()?.project?.id ?? null;
  // The saved tool rather than the route, which also changes when Home covers it.
  const tool = projectId ? preferences.workspaceViews[projectId]?.activeTool ?? null : null;
  const browsing = !belongsToComputer(preferences.sidebarMode) || globalHomeOpen;
  const threads = `${state.focusRevision}:${state.layout.activeId ?? ""}`;
  const seen = useRef({ projectId, tool, threads });
  useEffect(() => {
    const last = seen.current;
    if (last.projectId === projectId && last.tool === tool && last.threads === threads) return;
    seen.current = { projectId, tool, threads };
    const leaves = leavesOtherComputer({ browsing, projectChanged: last.projectId !== projectId, toolOpened: tool !== null && last.tool !== tool,
      threadOpened: last.threads !== threads && state.layout.activeId !== null });
    if (leaves) close(); else cover();
  }, [projectId, tool, threads, state.layout.activeId, browsing, close, cover]);
  // With nothing covering it any more, the chosen workspace is what Threads and Bots show.
  useEffect(() => { if (selectedId && !activeId && !browsing) uncover(); }, [selectedId, activeId, browsing, uncover]);
}
