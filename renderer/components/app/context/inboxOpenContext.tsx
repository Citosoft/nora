import { createContext, useCallback, useEffect, useMemo, useState } from "react";
import { inboxClient } from "@/components/app/clients/inboxClient";
import { organizationClient } from "@/components/app/clients/organizationClient";
import { SharedThreadViewerDialog } from "@/components/app/dialogs/SharedThreadViewerDialog";
import { isChat } from "@/components/app/logic/directChats";
import type { LocalSharedThreadTarget } from "@/components/app/types/sharedThreads.types";
import { useOpenRemoteThread } from "@/components/app/hooks/useOpenRemoteThread";
import { useNativeRuntimePorts } from "@/components/app/hooks/useNativeRuntimePorts";
import { useWorkspaceNavigation } from "@/components/app/hooks/useWorkspaceNavigation";
import { useWorkflowLaunch } from "@/components/app/hooks/useWorkflowLaunch";
import { useOptionalSessionCenterPorts } from "@/components/app/context/sessionCenterPortsContext";
import type { InboxTarget } from "@shared/types/inbox/inbox.types";
import type { InboxOpenProviderProps, InboxOpenValue } from "@/components/app/types/inbox.types";

/** Shows what an inbox item is about (its thread, workflow run monitor or connector settings), or the inbox itself. */
export const InboxOpenContext = createContext<InboxOpenValue | null>(null);

export function InboxOpenProvider({ children }: InboxOpenProviderProps) {
  const { store } = useNativeRuntimePorts();
  const openRemoteThread = useOpenRemoteThread();
  const { closeTool, setPreferences } = useWorkspaceNavigation();
  const { openRun } = useWorkflowLaunch();
  const onOpenConnectorSettings = useOptionalSessionCenterPorts()?.onOpenConnectorSettings;
  const [activeSharedThread, setActiveSharedThread] = useState<LocalSharedThreadTarget | null>(null);
  const openHere = useCallback((target: InboxTarget): void => {
    switch (target.kind) {
      case "thread": {
        closeTool();
        const conversation = store.snapshot().summaries.find((entry) => entry.conversation.id === target.conversationId)?.conversation;
        if (conversation && isChat(conversation)) {
          setPreferences((current) => ({ ...current, sidebarMode: "bots" }));
        }
        store.openThread(target.conversationId);
        return;
      }
      case "workflow": openRun(target.projectId, target.runId); return;
      case "connectors": onOpenConnectorSettings?.(); return;
      case "app": closeTool(); setPreferences((current) => ({ ...current, sidebarMode: "apps", activeAppId: target.appId })); store.showHome(); return;
      case "org-thread": {
        void organizationClient.listThreadLinks().then((links) => {
          const owned = links.find((entry) => entry.server === target.server && entry.orgId === target.orgId && entry.threadId === target.threadId);
          if (owned) {
            closeTool();
            store.openThread(owned.conversationId);
          } else {
            setActiveSharedThread({ server: target.server, orgId: target.orgId, threadId: target.threadId });
          }
        }).catch(() => {
          setActiveSharedThread({ server: target.server, orgId: target.orgId, threadId: target.threadId });
        });
        return;
      }
      case "inbox": closeTool(); setPreferences((current) => ({ ...current, sidebarMode: "inbox" })); store.showHome(); return;
    }
  }, [closeTool, store, openRun, onOpenConnectorSettings, setPreferences]);
  // A clicked inbox notification shows its item, even a thread hidden from the sidebar.
  const open = useCallback((target: InboxTarget, runtimeId: string | null = null): void => {
    if (runtimeId === null) { openHere(target); return; }
    const shown = target.kind === "thread" ? openRemoteThread(runtimeId, target.conversationId) : Promise.resolve(false);
    void shown.catch(() => false).then((opened) => { if (!opened) openHere({ kind: "inbox" }); });
  }, [openHere, openRemoteThread]);
  useEffect(() => inboxClient.onOpen(({ target, runtimeId }) => open(target, runtimeId)), [open]);
  const value = useMemo<InboxOpenValue>(() => ({ open }), [open]);
  return (
    <InboxOpenContext.Provider value={value}>
      {children}
      <SharedThreadViewerDialog target={activeSharedThread} onClose={() => setActiveSharedThread(null)} />
    </InboxOpenContext.Provider>
  );
}
