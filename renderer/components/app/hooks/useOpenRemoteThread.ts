import { useCallback } from "react";
import { useRemoteRuntimesStore } from "@/components/app/hooks/useRemoteRuntimes";
import { useWorkspaceNavigation } from "@/components/app/hooks/useWorkspaceNavigation";
import { isChat } from "@/components/app/logic/directChats";
import type { RemoteRuntimesStore } from "@/components/app/types/remoteRuntimes.types";

/** Opens a thread on another computer in the view it belongs to: Bots for a bot or group chat, otherwise Threads. */
export function useOpenRemoteThread(): RemoteRuntimesStore["openThread"] {
  const store = useRemoteRuntimesStore();
  const { setPreferences } = useWorkspaceNavigation();
  return useCallback(async (runtimeId, conversationId) => {
    if (!await store.openThread(runtimeId, conversationId)) return false;
    const threads = store.snapshot().hosts.find((host) => host.runtime.runtimeId === runtimeId)?.content?.threads.snapshot();
    const conversation = threads?.summaries.find((entry) => entry.conversation.id === conversationId)?.conversation;
    setPreferences((current) => ({ ...current, sidebarMode: conversation && isChat(conversation) ? "bots" : "threads" }));
    return true;
  }, [store, setPreferences]);
}
