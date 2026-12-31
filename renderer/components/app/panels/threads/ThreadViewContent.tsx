import { useRemoteHost } from "@/components/app/hooks/useRemoteHost";
import { useContext, useMemo } from "react";
import { NativeRuntimeContext } from "@/components/app/context/nativeRuntimeContext";
import { noraSessionClient } from "@/components/app/clients/noraSessionClient";
import { workspaceForThread } from "@/components/app/logic/thread-workspace/checkouts";
import { previousWorkspaceProvider } from "@/components/app/logic/thread-workspace/previousProvider";
import { createThreadWorktree } from "@/components/app/logic/thread-workspace/worktreeCheckout";
import { NativeConversationContext } from "@/components/app/context/nativeConversationContext";
import { useThreadCenterPorts } from "@/components/app/hooks/useThreadCenterPorts";
import { useOptionalWorkspaceSidebarPorts } from "@/components/app/hooks/useWorkspaceSidebarPorts";
import { useOptionalSessionCenterPorts } from "@/components/app/hooks/useSessionCenterPorts";
import { NativeConversationPanel } from "@/components/app/panels/conversations/NativeConversationPanel";
import { ChatConversationPanel } from "@/components/app/panels/chat/ChatConversationPanel";
import { isChat } from "@/components/app/logic/directChats";
import { buildBotWorkThreads, buildChatWorkThreads } from "@/components/app/logic/chatWorkThreads";
import type { NativeConversationPorts } from "@/components/app/types/nativePanels.types";
import type { ThreadViewContentProps } from "@/components/app/types/thread-workspace/ports.types";

/** The same document reference can be mounted by a tab or a grid pane. */
export function ThreadViewContent({ documentId }: ThreadViewContentProps) {
  const { state, store, userDisplayName } = useThreadCenterPorts();
  const threadForge = useOptionalWorkspaceSidebarPorts()?.threadForge ?? null;
  const sessionCenter = useOptionalSessionCenterPorts();
  const openThreadSettings = sessionCenter?.onOpenThreadSettings;
  const openBotSettings = sessionCenter?.onOpenBotSettings;
  const threadBackdrop = sessionCenter?.threadBackdrop ?? null;
  const providerSetup = sessionCenter?.providerSetup ?? null;
  const document = state.layout.documents.find((entry) => entry.id === documentId);
  const native = useContext(NativeRuntimeContext);
  const remoteHost = useRemoteHost();
  const baseWorkspace = state.boot.workspaces.find((entry) => entry.id === document?.workspaceId);
  const conversationId = document?.target.kind === "thread" ? document.target.conversationId : null;
  const conversationWorkspace = state.summaries.find((entry) => entry.conversation.id === conversationId)?.conversation.workspace;
  const checkoutId = document?.checkoutId;
  // The composer, model catalog and branch insights all follow the checkout the thread runs in.
  const workspace = useMemo(() => baseWorkspace ? workspaceForThread(baseWorkspace, { checkoutId, conversationWorkspace }) : undefined,
    [baseWorkspace, checkoutId, conversationWorkspace]);
  // Worktrees are created through this computer's own project session.
  const workspaceProjectId = !remoteHost && baseWorkspace?.workspace.versionControl === "git" && baseWorkspace.kind !== "personal" ? baseWorkspace.id : null;
  const request = native?.request;
  const latestFailure = state.summaries.find((summary) => summary.conversation.id === conversationId)?.latestRun?.failure ?? null;
  const visible = state.layout.activeId === documentId;
  const actions = useMemo(() => ({
    addThreadReference: (id: string) => store.addThreadReference(documentId, id),
    removeThreadReference: (id: string) => store.removeThreadReference(documentId, id),
    addAttachments: (files: Parameters<NativeConversationPorts["addAttachments"]>[0]) => store.addAttachments(documentId, files),
    removeAttachment: (id: string) => store.removeAttachment(documentId, id),
    setText: (text: string) => store.setText(documentId, text),
    setBinding: (...[binding, origin]: Parameters<NativeConversationPorts["setBinding"]>) => store.setBinding(documentId, binding, origin),
    submit: () => store.submit(documentId),
    discardPending: () => store.discardPending(documentId),
    execute: (command: Parameters<NativeConversationPorts["execute"]>[0]) => store.execute(documentId, command),
    quickReply: (instruction: string) => store.quickReply(documentId, instruction),
    retryRun: (...[run, hasQueued]: Parameters<NativeConversationPorts["retryRun"]>) => store.retryRun(documentId, run, hasQueued),
    handoverProvider: (expectedProvider: Parameters<NativeConversationPorts["handoverProvider"]>[0], nextProvider: Parameters<NativeConversationPorts["handoverProvider"]>[1], instruction: string) =>
      store.handoverProvider(documentId, expectedProvider, nextProvider, instruction),
    compact: () => store.compact(documentId),
    selectWorkspace: (workspaceId: string) => store.selectWorkspace(documentId, workspaceId),
    selectCheckout: (id: string | null) => store.selectCheckout(documentId, id),
    setAdditionalDirectories: (directories: readonly string[]) => store.setAdditionalDirectories(documentId, directories),
    createWorktree: workspaceProjectId && request ? async (branch: string, baseRef: string | null) => {
      const checkout = await createThreadWorktree(workspaceProjectId, branch, baseRef, {
        createWorktree: (payload) => noraSessionClient.createWorktree(payload),
        syncCheckouts: (projectId) => request({ kind: "sync-checkouts", projectId })
      });
      store.selectCheckout(documentId, checkout.checkoutId);
    } : null,
    openThread: (id: string) => store.openThread(id),
    openNewThread: () => { if (document?.workspaceId) store.openDraft({ workspaceId: document.workspaceId }); },
    forkThread: async (sourceConversationId: string, itemId: string) => {
      const forkedId = crypto.randomUUID();
      await store.client.execute({ kind: "fork", commandId: crypto.randomUUID(), conversationId: forkedId, sourceConversationId, itemId });
      await store.refresh();
      store.openThread(forkedId);
    },
    settleThread: (id: string) => store.setSettled({ kind: "thread", conversationId: id }, true),
    resetDirectChat: () => store.resetDirectChat(documentId)
  }), [store, documentId, workspaceProjectId, request]);
  const summary = state.summaries.find((entry) => entry.conversation.id === conversationId);
  const chat = !!document?.direct || !!document?.group || (!!summary && isChat(summary.conversation));
  const workThreads = useMemo(() => chat && conversationId ? buildChatWorkThreads(state.summaries, conversationId, state.boot.workspaces) : [],
    [chat, conversationId, state.summaries, state.boot.workspaces]);
  const directBotId = summary?.conversation.direct?.botId ?? document?.direct?.botId;
  const botWorkThreads = useMemo(() => directBotId ? buildBotWorkThreads(state.summaries, directBotId, state.boot.environmentId, state.boot.workspaces) : workThreads,
    [directBotId, state.summaries, state.boot.environmentId, state.boot.workspaces, workThreads]);
  const referenceChoices = useMemo(() => state.summaries.filter((summary) => summary.conversation.source?.kind !== "workflow" && summary.conversation.id !== conversationId
    && summary.conversation.workspace.environmentId === state.boot.environmentId).map(({ conversation }) => ({ id: conversation.id, title: conversation.title,
      workspace: state.boot.workspaces.find((entry) => entry.id === conversation.workspace.projectId)?.name ?? conversation.workspace.path, settled: !!conversation.archivedAt })),
    [state.summaries, state.boot.environmentId, state.boot.workspaces, conversationId]);
  const inheritedBinding = useMemo(
    () => !conversationId && document && !document.direct && !document.group && document.source?.kind !== "app"
      ? previousWorkspaceProvider(state, document.workspaceId)
      : null,
    [conversationId, document, state]
  );
  const ports = useMemo<NativeConversationPorts | null>(() => document && workspace && baseWorkspace ? { visible, client: store.client, workspace, baseWorkspace, state: state.boot, userDisplayName, threadForge, openThreadSettings, openBotSettings, referenceChoices, workThreads, botWorkThreads, threadBackdrop, providerSetup, inheritedBinding,
    document, runtime: state.runtime[documentId] ?? { busy: false, error: null, readyBinding: null }, storageError: state.storageError, latestFailure, ...actions } : null,
  [visible, store.client, workspace, baseWorkspace, state.boot, document, state.runtime, state.storageError, latestFailure, actions, documentId, userDisplayName, threadForge, openThreadSettings, openBotSettings, referenceChoices, workThreads, botWorkThreads, threadBackdrop, providerSetup, inheritedBinding]);
  if (!ports) return <section className="p-6 text-sm text-muted-foreground" role="status">This thread's workspace is unavailable on its owning host. Its saved draft has been retained.</section>;
  return <NativeConversationContext.Provider value={ports}>{chat ? <ChatConversationPanel /> : <NativeConversationPanel />}</NativeConversationContext.Provider>;
}
