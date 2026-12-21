import { useMemo } from "react";
import { updateWorkspaceView } from "@/components/app/logic/workspace-navigation/viewState";
import { useInboxOpen } from "./useInboxOpen";
import { useThreadCenterPorts } from "./useThreadCenterPorts";
import { useWorkflowLaunch } from "./useWorkflowLaunch";
import { useWorkspaceNavigation } from "./useWorkspaceNavigation";
import type { InboxTarget } from "@shared/types/inbox/inbox.types";
import type { ThreadNavigationRow } from "@/components/app/types/thread-workspace/ports.types";
import type { WorkActions } from "@/components/app/types/work-home/workHome.types";

/** What the Work surfaces (Home, the palette) do when you pick something, so each means the same thing wherever it is picked. */
export function useWorkActions(workspaceId: string, projectId: string): WorkActions {
  const { store } = useThreadCenterPorts();
  const { open: openInboxTarget } = useInboxOpen();
  const { runWorkflow } = useWorkflowLaunch();
  const navigation = useWorkspaceNavigation();
  const { selectSidebarMode, setPreferences, openTool } = navigation;
  return useMemo<WorkActions>(() => ({
    ask: (text) => { store.openDraft({ workspaceId, text }); },
    askBot: (botId, text) => { store.openDraft({ workspaceId, direct: { botId }, text: text || undefined }); },
    openThread: (row: ThreadNavigationRow) => {
      if (row.target.kind === "draft") store.focusDocument(row.target.documentId);
      else store.openThread(row.target.conversationId);
    },
    openTarget: (target: InboxTarget) => openInboxTarget(target),
    openApp: (appId) => {
      selectSidebarMode("apps");
      setPreferences((current) => ({ ...current, activeAppId: appId }));
    },
    openDocument: (path) => {
      setPreferences((current) => updateWorkspaceView(current, projectId, { documentPath: path, documentKind: "notes" }));
      openTool(projectId, "documents");
    },
    runAutomation: (definitionId) => runWorkflow(projectId, definitionId)
  }), [store, workspaceId, projectId, openInboxTarget, runWorkflow, selectSidebarMode, setPreferences, openTool]);
}
