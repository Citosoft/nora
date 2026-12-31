import { useLayoutEffect, useRef } from "react";
import { useWorkspaceSessionPanelActions } from "@/components/app/context/workspaceSessionPanelContext";
import { useNativeRuntimePorts } from "@/components/app/hooks/useNativeRuntimePorts";
import { useWorkspaceNavigation } from "@/components/app/hooks/useWorkspaceNavigation";
import { useWorkspaceView } from "@/components/app/hooks/useWorkspaceView";
import {
  currentVisit,
  EMPTY_TAB_NAVIGATION_HISTORY,
  findVisitedTab,
  recordTabVisit,
  stepTabHistory
} from "@/components/app/logic/tabNavigationHistory";
import type { NavigationHistoryInput, NavigationVisit, SidebarDestination, TabNavigationHistoryState } from "@/components/app/types/tabNavigationHistory.types";

export function useNavigationHistory(input: NavigationHistoryInput) {
  const { projectId, tabsByMode, tools, focusTab, dismissOverlay, showForgeList } = input;
  const { openTool, closeTool, openGlobalHome, closeGlobalHome, setPreferences } = useWorkspaceNavigation();
  const { updateView } = useWorkspaceView(projectId ?? "");
  const { store } = useNativeRuntimePorts();
  const actions = useWorkspaceSessionPanelActions();
  const histories = useRef(new Map<string, TabNavigationHistoryState>());
  const previous = (projectId ? histories.current.get(projectId) : undefined) ?? EMPTY_TAB_NAVIGATION_HISTORY;
  const history = projectId && !input.overlayOpen
    ? recordTabVisit(previous, currentVisit(input))
    : previous;
  useLayoutEffect(() => {
    if (projectId) histories.current.set(projectId, history);
  }, [history, projectId]);

  function showSidebar(destination: SidebarDestination): void {
    closeTool();
    actions.onExitSplitView();
    setPreferences((current) => ({ ...current, ...destination }));
    store.showHome();
  }

  function restore(id: string, visit: NavigationVisit): void {
    if (visit.mode !== "threads" && visit.mode !== "bots") dismissOverlay();
    switch (visit.mode) {
      case "home":
        openGlobalHome();
        return;
      case "obsidian":
        updateView({ documentKind: "obsidian", documentPath: visit.id });
        openTool(id, "documents");
        return;
      case "tool":
        if (visit.id === "documents" && input.obsidianPath !== undefined) {
          updateView({ documentKind: "notes", documentPath: null });
        }
        if (visit.id === "tasks") updateView({ taskPath: null });
        if (visit.id === "issues" || visit.id === "merge-requests") showForgeList();
        openTool(id, visit.id);
        return;
      case "threads-home": return showSidebar({ sidebarMode: "threads" });
      case "bots-home": return showSidebar({ sidebarMode: "bots", botsHome: visit.id });
      case "inbox": return showSidebar({ sidebarMode: "inbox", inboxView: visit.id });
      case "apps": return showSidebar({ sidebarMode: "apps", activeAppId: visit.id });
      case "mobile": return showSidebar({ sidebarMode: "mobile" });
      default: {
        const tab = findVisitedTab(tabsByMode, visit.mode, visit.id);
        if (tab) {
          closeGlobalHome();
          focusTab(visit.mode, tab);
        }
      }
    }
  }

  function command(direction: -1 | 1) {
    const next = stepTabHistory(history, direction, tabsByMode, tools);
    if (!next || !projectId) return null;
    return () => {
      // Move the cursor before focus changes. Recording the restored view then preserves Forward.
      histories.current.set(projectId, next);
      restore(projectId, next.entries[next.index]);
    };
  }

  if (input.overlayOpen) return { navigateBack: dismissOverlay, navigateForward: null };
  return { navigateBack: command(-1), navigateForward: command(1) };
}
