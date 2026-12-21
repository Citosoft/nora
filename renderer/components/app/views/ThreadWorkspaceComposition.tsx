import { useEffect, useMemo } from "react";
import { ThreadNavigationContext, ThreadCenterContext, ThreadTabsContext } from "@/components/app/context/threadWorkspaceContext";
import { useThreadWorkspaceSnapshot } from "@/components/app/hooks/useThreadWorkspaceSnapshot";
import { useUserDisplayName } from "@/components/app/hooks/useUserDisplayName";
import { createExternalDiscoveryStore } from "@/components/app/logic/thread-workspace/externalDiscovery";
import { threadDocumentTitle } from "@/components/app/logic/thread-workspace/changes";
import type { ThreadWorkspaceCompositionProps, ThreadNavigationPorts, ThreadCenterPorts, ThreadTabsPorts } from "@/components/app/types/thread-workspace/ports.types";

/** Region providers mount inside Nora's shell; this component renders no replacement chrome or layout. */
export function ThreadWorkspaceComposition({ store, children }: ThreadWorkspaceCompositionProps) {
  const state = useThreadWorkspaceSnapshot(store);
  const userDisplayName = useUserDisplayName();
  useEffect(() => store.start(), [store]);
  useEffect(() => {
    const updateFocus = () => store.setWindowFocused(document.hasFocus() && document.visibilityState === "visible");
    updateFocus();
    window.addEventListener("focus", updateFocus);
    window.addEventListener("blur", updateFocus);
    document.addEventListener("visibilitychange", updateFocus);
    return () => {
      window.removeEventListener("focus", updateFocus);
      window.removeEventListener("blur", updateFocus);
      document.removeEventListener("visibilitychange", updateFocus);
    };
  }, [store]);
  // Keyed to the store so discovered sessions survive sidebar remounts and workspace switches for the window's lifetime.
  const externalSessions = useMemo(() => createExternalDiscoveryStore({ client: store.client }), [store]);
  const actions = useMemo(() => ({
    externalSessions, resumeExternal: store.resumeExternal, pinExternal: store.pinExternal, setSettled: store.setSettled,
    renameThread: store.renameThread,
    discardDraft: store.discardDraft,
    focusWorkspace: store.focusWorkspace,
    showHome: store.showHome,
    openDraft: (workspaceId: string, text?: string, botId?: string) => {
      store.openDraft({ workspaceId, text, ...(botId && { direct: { botId } }) });
    },
    openRow: (row: Parameters<ThreadNavigationPorts["openRow"]>[0]) => {
      if (row.target.kind === "draft") store.focusDocument(row.target.documentId);
      else store.openThread(row.target.conversationId);
    },
    setThreadVisible: store.setThreadVisible,
    togglePin: store.togglePin, refresh: () => { void store.refresh(); }
  }), [store, externalSessions]);
  const navigation = useMemo<ThreadNavigationPorts>(() => ({ state, ...actions }), [state, actions]);
  const center = useMemo<ThreadCenterPorts>(() => ({ state, store, userDisplayName }), [state, store, userDisplayName]);
  const tabs = useMemo<ThreadTabsPorts>(() => ({
    documents: state.layout.openIds.flatMap((id) => {
      const entry = state.layout.documents.find((document) => document.id === id);
      return entry?.workspaceId === state.layout.focusedWorkspaceId ? [entry] : [];
    }),
    titles: Object.fromEntries(state.layout.documents.map((entry) => [entry.id, threadDocumentTitle(entry, state.summaries)])),
    activeId: state.layout.activeId, focus: store.focusDocument, close: store.closeDocument
  }), [state.layout, state.summaries, store]);
  return <ThreadNavigationContext.Provider value={navigation}><ThreadTabsContext.Provider value={tabs}>
    <ThreadCenterContext.Provider value={center}>{children}</ThreadCenterContext.Provider>
  </ThreadTabsContext.Provider></ThreadNavigationContext.Provider>;
}
