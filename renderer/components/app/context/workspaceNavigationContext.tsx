import { useActiveRemoteHost, useRemoteRuntimesStore, useSelectedRemoteHost } from "@/components/app/hooks/useRemoteRuntimes";
import { useReturnToThisComputer } from "@/components/app/hooks/useReturnToThisComputer";
import { openRoleHome } from "@/components/app/logic/workspace-navigation/roleHome";
import { trackAnalyticsEvent } from "@/lib/analytics";
import { createContext, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useWorkspaceToolNavigation } from "@/components/app/hooks/useWorkspaceToolNavigation";
import { useNavigationShortcuts } from "@/components/app/hooks/useNavigationShortcuts";
import { useThreadNavigationPorts } from "@/components/app/hooks/useThreadNavigationPorts";
import { useThreadTabsPorts } from "@/components/app/hooks/useThreadTabsPorts";
import { useRemoteTools } from "@/components/app/hooks/useRemoteTools";
import { belongsToComputer } from "@/components/app/logic/remote-runtimes/hosts";
import { leaveBotChat } from "@/components/app/logic/thread-workspace/leaveBotChat";
import { parseSidebarPreferences, SIDEBAR_PREFERENCES_KEY } from "@/components/app/logic/workspace-navigation/preferences";
import type { SidebarMode, WorkspaceNavigationProviderProps, WorkspaceNavigationValue, WorkspaceToolId } from "@/components/app/types/workspaceNavigation.types";

export const WorkspaceNavigationContext = createContext<WorkspaceNavigationValue | null>(null);
export function WorkspaceNavigationProvider({ children }: WorkspaceNavigationProviderProps) {
  const { state, setThreadVisible, showHome } = useThreadNavigationPorts();
  const threadTabs = useThreadTabsPorts();
  const [preferences, updatePreferences] = useState(() => {
    try { return parseSidebarPreferences(localStorage.getItem(SIDEBAR_PREFERENCES_KEY)); }
    catch { return parseSidebarPreferences(null); }
  });
  const [preferenceError, setPreferenceError] = useState<string | null>(null);
  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_PREFERENCES_KEY, JSON.stringify(preferences));
      setPreferenceError(null);
    } catch {
      setPreferenceError("Sidebar preferences could not be saved. Your choices are kept for this session.");
    }
  }, [preferences]);
  const setPreferences = updatePreferences;
  const { route, openedTools, globalHomeOpen, closeGlobalHome, ...tools } = useWorkspaceToolNavigation({ preferences, setPreferences });
  useReturnToThisComputer({ preferences, globalHomeOpen });
  const { close: leaveRemote, cover: coverRemote } = useRemoteRuntimesStore();
  const remoteThreads = useSelectedRemoteHost()?.content?.threads ?? null;
  const remoteTools = useRemoteTools();
  const remoteOpen = useActiveRemoteHost() !== null;
  const { openGlobalHome, openTool, closeTool, returnToThread } = useMemo(() => ({
    openGlobalHome() { coverRemote(); tools.openGlobalHome(); },
    openTool(projectId: string, tool: WorkspaceToolId) { leaveRemote(); tools.openTool(projectId, tool); },
    closeTool() { coverRemote(); tools.closeTool(); },
    returnToThread() { leaveRemote(); tools.returnToThread(); }
  }), [leaveRemote, coverRemote, tools.openGlobalHome, tools.openTool, tools.closeTool, tools.returnToThread]);
  // However it was opened, another computer's workspace is seen in Threads or Bots with nothing over it.
  useEffect(() => {
    if (!remoteOpen) return;
    closeGlobalHome();
    setPreferences((current) => belongsToComputer(current.sidebarMode) ? current : { ...current, sidebarMode: "threads" });
  }, [remoteOpen, closeGlobalHome, setPreferences]);
  const { personalization } = state.boot;
  const role = personalization.defaultRole;
  const previous = useRef(role);
  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = role;
    if (!before || !role) return;
    if (before.id !== role.id ||
        (before.id === "custom" && role.id === "custom" && before.description !== role.description)) {
      openRoleHome({ closeTool, setPreferences }, showHome);
    }
  }, [role, closeTool, setPreferences, showHome]);

  // Choosing Bots, Apps or Inbox opens its home; going back to Threads keeps an open regular thread,
  // or switches off a bot chat onto the workspace's open thread / home so bot chats stay in Bots view.
  const selectSidebarMode = useCallback((sidebarMode: SidebarMode): void => {
    if (remoteTools && belongsToComputer(sidebarMode)) {
      setPreferences((current) => ({ ...current, sidebarMode }));
      remoteTools.select(null);
      if (remoteThreads && sidebarMode === "bots") remoteThreads.showHome();
      else if (remoteThreads) leaveBotChat(remoteThreads.snapshot(), { focus: remoteThreads.focusDocument, showHome: remoteThreads.showHome });
      return;
    }
    setPreferences((current) => ({ ...current, sidebarMode }));
    trackAnalyticsEvent({ name: "view.opened", properties: { view: `sidebar:${sidebarMode}` } });
    closeTool();
    if (sidebarMode !== "threads") {
      showHome();
      return;
    }
    leaveBotChat(state, { focus: threadTabs.focus, showHome });
  }, [closeTool, remoteTools, remoteThreads, setPreferences, showHome, state, threadTabs.focus]);
  useNavigationShortcuts({ openTool, selectSidebarMode });
  const threadVisible = !route && !globalHomeOpen && !remoteOpen;
  useEffect(() => { setThreadVisible(threadVisible); }, [setThreadVisible, threadVisible]);
  const value = useMemo<WorkspaceNavigationValue>(() => ({ route, openedTools, globalHomeOpen, openGlobalHome, closeGlobalHome, openTool, closeTool, returnToThread, selectSidebarMode, preferences, setPreferences, preferenceError }),
    [route, openedTools, globalHomeOpen, openGlobalHome, closeGlobalHome, openTool, closeTool, returnToThread, selectSidebarMode, preferences, setPreferences, preferenceError]);
  return <WorkspaceNavigationContext.Provider value={value}>{children}</WorkspaceNavigationContext.Provider>;
}
