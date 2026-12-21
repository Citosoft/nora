import { openRoleHome } from "@/components/app/logic/workspace-navigation/roleHome";
import { trackAnalyticsEvent } from "@/lib/analytics";
import { createContext, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useWorkspaceToolNavigation } from "@/components/app/hooks/useWorkspaceToolNavigation";
import { useNavigationShortcuts } from "@/components/app/hooks/useNavigationShortcuts";
import { useThreadNavigationPorts } from "@/components/app/hooks/useThreadNavigationPorts";
import { useThreadTabsPorts } from "@/components/app/hooks/useThreadTabsPorts";
import { isBotChatDocument } from "@/components/app/logic/directChats";
import { parseSidebarPreferences, SIDEBAR_PREFERENCES_KEY } from "@/components/app/logic/workspace-navigation/preferences";
import type { SidebarMode, WorkspaceNavigationProviderProps, WorkspaceNavigationValue } from "@/components/app/types/workspaceNavigation.types";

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
  const { route, openedTools, globalHomeOpen, openGlobalHome, closeGlobalHome, openTool, closeTool, returnToThread } = useWorkspaceToolNavigation({ preferences, setPreferences });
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
    setPreferences((current) => ({ ...current, sidebarMode }));
    trackAnalyticsEvent({ name: "view.opened", properties: { view: `sidebar:${sidebarMode}` } });
    closeTool();
    if (sidebarMode !== "threads") {
      showHome();
      return;
    }
    const activeDoc = state.layout.activeId
      ? state.layout.documents.find((entry) => entry.id === state.layout.activeId) ?? null
      : null;
    if (activeDoc && isBotChatDocument(state, activeDoc)) {
      const fallbackThread = state.layout.openIds
        .map((id) => state.layout.documents.find((entry) => entry.id === id) ?? null)
        .filter((entry): entry is NonNullable<typeof entry> =>
          Boolean(entry && entry.workspaceId === state.layout.focusedWorkspaceId && !isBotChatDocument(state, entry))
        )
        .at(-1);
      if (fallbackThread) {
        threadTabs.focus(fallbackThread.id);
      } else {
        showHome();
      }
    }
  }, [closeTool, setPreferences, showHome, state, threadTabs.focus]);
  useNavigationShortcuts({ openTool, selectSidebarMode });
  const threadVisible = !route && !globalHomeOpen;
  useEffect(() => { setThreadVisible(threadVisible); }, [setThreadVisible, threadVisible]);
  const value = useMemo<WorkspaceNavigationValue>(() => ({ route, openedTools, globalHomeOpen, openGlobalHome, closeGlobalHome, openTool, closeTool, returnToThread, selectSidebarMode, preferences, setPreferences, preferenceError }),
    [route, openedTools, globalHomeOpen, openGlobalHome, closeGlobalHome, openTool, closeTool, returnToThread, selectSidebarMode, preferences, setPreferences, preferenceError]);
  return <WorkspaceNavigationContext.Provider value={value}>{children}</WorkspaceNavigationContext.Provider>;
}
