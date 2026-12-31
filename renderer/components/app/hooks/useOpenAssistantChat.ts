import { useCallback, useMemo } from "react";
import { useCanonicalAppSnapshot } from "@/components/app/hooks/useAppDomainState";
import { useNativeRuntimePorts } from "@/components/app/hooks/useNativeRuntimePorts";
import { useThreadWorkspaceSnapshot } from "@/components/app/hooks/useThreadWorkspaceSnapshot";
import { useWorkspaceNavigation } from "@/components/app/hooks/useWorkspaceNavigation";
import {
  isAssistantChatVisible,
  openOrFocusAssistantChat
} from "@/components/app/logic/assistantChatShortcut";
import type {
  UseOpenAssistantChatArgs,
  UseOpenAssistantChatResult
} from "@/components/app/types/titleBarBrand.types";

/** Opens or focuses Nora's built-in assistant chat from the signed-in shell chrome. */
export function useOpenAssistantChat({
  settingsOpen,
  closeSettingsPage,
  onError
}: UseOpenAssistantChatArgs): UseOpenAssistantChatResult {
  const snapshot = useCanonicalAppSnapshot();
  const { store } = useNativeRuntimePorts();
  const threadState = useThreadWorkspaceSnapshot(store);
  const { route, globalHomeOpen, closeTool, preferences, setPreferences } = useWorkspaceNavigation();
  const activeProjectId = snapshot?.project?.id ?? null;

  const setSidebarModeBots = useCallback(() => {
    setPreferences((current) => (current.sidebarMode === "bots" ? current : { ...current, sidebarMode: "bots" }));
  }, [setPreferences]);

  const openAssistantChat = useCallback(() => {
    openOrFocusAssistantChat({
      store,
      activeProjectId,
      settingsOpen,
      closeSettingsPage,
      closeTool,
      setSidebarModeBots,
      onError
    });
  }, [activeProjectId, closeSettingsPage, closeTool, onError, setSidebarModeBots, settingsOpen, store]);

  const assistantChatActive = useMemo(
    () =>
      isAssistantChatVisible({
        threadState,
        settingsOpen,
        routeOpen: Boolean(route),
        globalHomeOpen,
        sidebarMode: preferences.sidebarMode
      }),
    [globalHomeOpen, preferences.sidebarMode, route, settingsOpen, threadState]
  );

  return { openAssistantChat, assistantChatActive };
}
