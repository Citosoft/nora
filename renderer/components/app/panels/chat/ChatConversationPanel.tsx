import { TranscriptHistory } from "@/components/app/shared/TranscriptHistory";
import { useComposerTagSource } from "@/components/app/hooks/useComposerTagSource";
import { RemoteAgentSetup } from "@/components/app/shared/RemoteAgentSetup";
import { useRemoteHost } from "@/components/app/hooks/useRemoteHost";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, User } from "lucide-react";
import { useAccount } from "@/components/app/hooks/useAccount";
import { useActiveOrgMembers } from "@/components/app/hooks/useActiveOrgMembers";
import { useLocalSharedThread } from "@/components/app/hooks/useLocalSharedThread";
import {
  buildContinueWithNoraPrompt,
  extractMentionedOrgMembers,
  memberMentionLabel
} from "@/components/app/logic/organizations/sharedThreadSync";
import { SharedThreadBar } from "@/components/app/panels/conversations/SharedThreadBar";
import type { PendingThreadShare } from "@/components/app/types/sharedThreads.types";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { CHAT_TAB } from "@/components/app/logic/chatTabs";
import { useChatTabs } from "@/components/app/hooks/useChatTabs";
import { chatBranchOrigin } from "@shared/bots/branches/origin";
import { ChatBranchView } from "./ChatBranchView";
import { ChatCloseThreadDialog } from "./ChatCloseThreadDialog";
import { DIRECT_BINDING, GROUP_BINDING } from "@shared/bots/chats";
import { effectiveBots } from "@shared/bots/catalog";
import { findChatBot, isNoraChat } from "@shared/bots/noraChat";
import { useNativeConversationPorts } from "@/components/app/hooks/useNativeConversationPorts";
import { useNativeConversation } from "@/components/app/hooks/useNativeConversation";
import { useThreadLinks } from "@/components/app/hooks/useThreadLinks";
import { useChatTranscript } from "@/components/app/hooks/useChatTranscript";
import { useChatActivity } from "@/components/app/hooks/useChatActivity";
import { useChatActivityView } from "@/components/app/hooks/useChatActivityView";
import { buildChatTimeline } from "@/components/app/logic/chatTimeline";
import { chatParticipants } from "@/components/app/logic/chatParticipants";
import { executionFailureMessage } from "@/components/app/logic/executionFailureMessage";
import { ThreadSignInCard } from "@/components/app/panels/conversations/ThreadSignInCard";
import { canRetryRun } from "@/components/app/logic/retryRun";
import { startingWorkspaces } from "@/components/app/logic/remote-runtimes/ownWorkspaces";
import { providerNeedingSignIn } from "@/components/app/logic/signInNeed";
import { BotAvatar } from "@/components/app/shared/BotAvatar";
import { NativeQueue } from "@/components/app/panels/conversations/NativeQueue";
import { ProviderSetupPanel } from "@/components/app/panels/conversations/ProviderSetupPanel";
import { ChatSidebar } from "./ChatSidebar";
import { useChatModel } from "@/components/app/hooks/useChatModel";
import { activeChatModel, pendingChatModel } from "@/components/app/logic/chatModel";
import { ChatHeader } from "./ChatHeader";
import { ChatGreeting } from "./ChatGreeting";
import { ChatTranscript } from "./ChatTranscript";
import { ChatTyping } from "./ChatTyping";
import { ChatRequests } from "./ChatRequests";
import { ChatComposer } from "./ChatComposer";
import { canForceEndThread } from "@/components/app/logic/threadStopControl";
import { willSteerFollowUp } from "@/components/app/logic/followUpSteering";
import { threadPreferences } from "@shared/personalization/threads";
import { ConnectorAuthPromptStack } from "@/components/app/panels/conversations/ConnectorAuthPromptStack";
import { ComputerUseAuthPromptStack } from "@/components/app/panels/conversations/ComputerUseAuthPromptStack";
import { BrowserPausePromptStack } from "@/components/app/panels/conversations/BrowserPausePromptStack";
import { SecretPromptStack } from "@/components/app/panels/conversations/SecretPromptStack";
import { ChatWorkspacePicker } from "./ChatWorkspacePicker";
import { useDirectChatFollowsWorkspace } from "@/components/app/hooks/useDirectChatFollowsWorkspace";
import type { ComposerEditorHandle } from "@/components/app/types/composerEditor.types";
import type { ChatTranscriptProps } from "@/components/app/types/chatPanels.types";
import { botConversationState } from "@/components/app/logic/botConversationState";
import type { BotAvatarState } from "@shared/types/bots/avatar.types";
import type { ChatSidebarThreads } from "@/components/app/types/chatThreadDetail.types";

/**
 * A bot chat (direct or group) as a messaging app: only what was said, a typing line while a bot works, and approvals as cards.
 * Everything the bots do happens in their work threads, linked from each reply.
 */
export function ChatConversationPanel() {
  const ports = useNativeConversationPorts();
  // Branches, connectors, sign-in prompts and the context preview all act on this computer, so a chat on another one goes without them.
  const remoteHost = useRemoteHost();
  const { client, document, workspace, runtime, setText, setBinding, submit, execute } = ports;
  const conversationId = document.target.kind === "thread" ? document.target.conversationId : null;
  const { view, error: loadError, older, reload } = useNativeConversation({ client, conversationId });
  const header = view?.header ?? null;
  const composer = useRef<ComposerEditorHandle>(null);
  const { transcript, requests } = useChatTranscript(view, conversationId);
  const onLinkClick = useThreadLinks(workspace.workspace.path);
  const bots = useMemo(() => effectiveBots(ports.state.personalization.bots, workspace.id, ports.state.sharedBots),
    [ports.state.personalization.bots, ports.state.sharedBots, workspace.id]);
  const { direct: draftDirect, group: draftGroup } = document;
  const participants = useMemo(() => chatParticipants(header?.conversation ?? null, { direct: draftDirect, group: draftGroup }, bots),
    [header?.conversation, draftDirect, draftGroup, bots]);
  const binding = participants?.kind === "group" ? GROUP_BINDING : DIRECT_BINDING;
  // Chats run on Nora's coordinators; the bots answer with their own models, so the send-ready binding is fixed.
  useEffect(() => { setBinding(binding, "inherited"); }, [binding, setBinding]);
  const entries = useMemo(() => buildChatTimeline(view?.items ?? [], ports.workThreads), [view?.items, ports.workThreads]);
  const activity = useChatActivityView(conversationId, useChatActivity(ports, conversationId, view?.items));
  const workThreads = useMemo(() => new Map(ports.workThreads.map((thread) => [thread.id, thread])), [ports.workThreads]);
  const chatTabs = useChatTabs(ports.workThreads, document.workspaceId);
  const { tab, startDraft } = chatTabs;
  const branchFromMessage = useCallback<NonNullable<ChatTranscriptProps["onBranch"]>>((entry) => {
    if (entry.author) startDraft(entry.author.botId,
      chatBranchOrigin({ ...entry, role: entry.from === "user" ? "user" : "assistant", author: entry.author }));
  }, [startDraft]);
  const tabThread = workThreads.get(tab) ?? null;
  const tabDraft = chatTabs.drafts.find((draft) => draft.key === tab) ?? null;
  const [closing, setClosing] = useState<string | null>(null);
  const confirmClose = async (threadId: string): Promise<void> => {
    await ports.settleThread(threadId);
    setClosing(null);
    if (chatTabs.tab === threadId) chatTabs.select(CHAT_TAB);
  };

  const active = header?.activeRuns[0];
  const busy = runtime.busy;
  const pending = document.pending;
  const settled = !!header?.conversation.archivedAt;
  const executionFailure = active ? active.failure : ports.latestFailure;
  const current = active ? [...ports.workThreads].filter((thread) => thread.working || thread.waiting).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0] ?? null : null;
  const speaker = participants?.kind === "direct" ? participants.bot : participants?.members.find((member) => member.botId === current?.botId) ?? null;
  const avatarState: BotAvatarState = settled ? "settled"
    : current?.waiting ? "waiting"
      : header ? botConversationState(header, view?.items ?? [], executionFailure)
        : executionFailure ? "failed" : "idle";
  const text = pending?.submit.instruction ?? document.text;
  const canSend = !busy && !settled && (!conversationId || !!header) && (!!pending || (!!runtime.readyBinding && !!document.text.trim()));
  const stoppable = !!active && !canForceEndThread(active.state);
  const endTurn = active && canForceEndThread(active.state)
    ? () => void execute({ kind: "interrupt", commandId: crypto.randomUUID(), conversationId: active.conversationId, runId: active.id })
    : null;
  const account = useAccount();
  const currentUserId = account.status === "signed-in" ? account.user.id : null;
  const orgMembers = useActiveOrgMembers(Boolean(conversationId));
  const otherOrgMembers = useMemo(
    () => (currentUserId ? orgMembers.members.filter((member) => member.userId !== currentUserId) : orgMembers.members),
    [orgMembers.members, currentUserId]
  );
  const directBot = participants?.kind === "direct" ? participants.bot : null;
  const sharedThread = useLocalSharedThread({
    conversationId,
    title: header?.conversation.title ?? (directBot ? `Chat with ${directBot.name}` : "Group chat"),
    bot: directBot ? { name: directBot.name, avatar: directBot.avatar } : null,
    ownerName: ports.userDisplayName ?? "Owner",
    items: view?.items ?? []
  });
  const [pendingShare, setPendingShare] = useState<PendingThreadShare | null>(null);
  useEffect(() => { setPendingShare(null); }, [conversationId]);
  useEffect(() => {
    if (ports.visible && sharedThread.thread && sharedThread.thread.unreadCount > 0) {
      void sharedThread.markRead();
    }
  }, [ports.visible, sharedThread.thread?.unreadCount, sharedThread.markRead]);

  const mentions = useMemo(() => {
    const botItems = participants?.kind === "group"
      ? participants.members.map((member) => ({
          id: member.botId,
          name: member.name,
          detail: member.role || undefined,
          kind: "bot" as const,
          icon: <BotAvatar avatar={member.avatar} size={20} />
        }))
      : [];
    const memberItems = conversationId
      ? otherOrgMembers.map((member) => ({
          id: `member:${member.userId}`,
          name: memberMentionLabel(member),
          detail: member.email ?? "Teammate",
          kind: "member" as const,
          icon: <User className="size-4 shrink-0 text-primary" aria-hidden="true" />
        }))
      : [];
    const combined = [...botItems, ...memberItems];
    return combined.length > 0 ? combined : undefined;
  }, [participants, conversationId, otherOrgMembers]);
  const tagSource = useComposerTagSource();
  const transcriptMentions = useMemo(() => mentions ?? bots.map(({ bot }) => ({ id: bot.id, name: bot.name,
    detail: bot.role || undefined, icon: <BotAvatar avatar={bot.avatar} size={20} /> })), [mentions, bots]);
  const direct = participants?.kind === "direct" ? participants.bot : null;
  const chatWorkspaces = useMemo(() => direct ? ports.state.workspaces.filter((entry) => entry.workspace.environmentId === ports.state.environmentId
    && !!findChatBot(ports.state.personalization.bots, entry.id, ports.state.sharedBots, direct.botId)) : [],
  [direct, ports.state.workspaces, ports.state.environmentId, ports.state.personalization.bots, ports.state.sharedBots]);
  const savedDirect = header?.conversation.direct;
  const offeredWorkspaces = useMemo(() => remoteHost ? startingWorkspaces(chatWorkspaces) : chatWorkspaces, [remoteHost, chatWorkspaces]);
  useDirectChatFollowsWorkspace(header?.conversation ?? null, document.workspaceId, offeredWorkspaces, execute);
  // Where new work starts: a direct chat's chosen workspace (it follows the one you open it in), or a group's own.
  const workingWorkspaceId = savedDirect?.workspaceId ?? header?.conversation.workspace.projectId ?? workspace.id;
  const chatModel = useChatModel(workingWorkspaceId, direct?.botId ?? null);
  const nextModel = direct && isNoraChat(direct.botId) && !active && !settled
    ? pendingChatModel(ports.state, entries, workThreads) : null;
  const workingWorkspaceName = ports.state.workspaces.find((entry) => entry.id === workingWorkspaceId)?.name ?? null;
  const contextRevision = `${header?.cursor ?? 0}:${ports.workThreads.map((thread) => `${thread.id}@${thread.updatedAt}`).join(",")}`;
  const context = useMemo(() => ({ chatId: savedDirect && !remoteHost ? conversationId : null, draft: document.text, revision: contextRevision }),
    [savedDirect, remoteHost, conversationId, document.text, contextRevision]);
  // Nora has no connector selection of its own; its threads use the account's connectors like any other Nora thread.
  const connectorSubject = useMemo(() => direct && !remoteHost && !isNoraChat(direct.botId) ? { workspaceId: workingWorkspaceId, botId: direct.botId } : null, [direct, remoteHost, workingWorkspaceId]);
  const footer = direct ? <ChatWorkspacePicker workspaces={chatWorkspaces.filter((entry) => entry.id === workingWorkspaceId || offeredWorkspaces.includes(entry))} selectedId={workingWorkspaceId}
    fixed={!savedDirect || savedDirect.scope.kind === "workspace"} disabled={busy || settled}
    onSelect={(workspaceId) => { if (header) void execute({ kind: "set-direct-workspace", commandId: crypto.randomUUID(), conversationId: header.conversation.id, workspaceId }); }} /> : undefined;
  const hasProviders = ports.state.providers.length > 0;
  const latestRun = view?.runHistory.runs.at(-1) ?? null;
  const signInProvider = providerNeedingSignIn({ failure: executionFailure, binding: null, workThreads: ports.workThreads, providers: ports.state.providers });
  const failureMessage = executionFailure ? executionFailureMessage(executionFailure) : null;
  const showFailureConfigActions = Boolean(
    failureMessage
    && hasProviders
    && (executionFailure?.code === "provider" || executionFailure?.code === "authentication")
    && (ports.providerSetup?.openProviderSettings || (direct && isNoraChat(direct.botId) && ports.openBotSettings))
  );
  const deliveryMessage = runtime.error ?? ports.storageError ?? (pending && !busy
    ? "Delivery of this message wasn't confirmed. Retry to send it, or discard it to unlock this chat." : null);
  if (!participants) return <section className="p-6 text-sm text-muted-foreground" role="status">This chat's bots are no longer available in this workspace.</section>;
  const name = participants.kind === "direct" ? participants.bot.name : "the group";
  const botOf = (botId: string | null) => participants.kind === "direct" ? participants.bot : participants.members.find((member) => member.botId === botId) ?? null;
  const branchTarget = tabThread ? { kind: "thread" as const, thread: tabThread } : tabDraft ? { kind: "draft" as const, draft: tabDraft } : null;
  const branchBot = tabThread ? tabThread.author ?? botOf(tabThread.botId) : tabDraft ? botOf(tabDraft.botId) : null;
  // Only a saved, current chat can be reset; a reset one is settled history, and a draft has nothing to reset.
  const reset = savedDirect && !savedDirect.retiredAt ? { disabled: busy || !!active || !!pending, run: ports.resetDirectChat } : null;
  const sidebarThreads: ChatSidebarThreads = { chatId: conversationId, onOpenFull: ports.openThread, resolve: (threadId) => {
    const thread = workThreads.get(threadId);
    const bot = thread ? thread.author ?? botOf(thread.botId) : null;
    return thread && bot ? { thread, bot } : null;
  } };
  return <Tabs value={tab} onValueChange={chatTabs.select} asChild><section className="flex min-h-0 min-w-0 flex-1 flex-col" aria-label={participants.kind === "direct" ? `Chat with ${participants.bot.name}` : "Group chat"}>
    <ChatHeader participants={participants} tabs={chatTabs.tabs} drafts={chatTabs.drafts}
      onNewBranch={conversationId && !remoteHost ? (botId) => chatTabs.startDraft(botId) : undefined} onCloseDraft={chatTabs.closeDraft} onCloseThread={setClosing} />
    <ChatCloseThreadDialog thread={closing ? workThreads.get(closing) ?? null : null} onCancel={() => setClosing(null)} onConfirm={confirmClose} />
    <TabsContent value={CHAT_TAB} className="flex min-h-0 flex-1">
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
    <TranscriptHistory scrollRef={transcript.ref} onNavigate={transcript.pauseFollowing}>
    <div ref={transcript.ref} onWheel={transcript.onWheel} onScroll={transcript.onScroll} className="min-h-0 flex-1 overflow-y-auto overscroll-contain pl-10 pr-5 pb-6">
      <div className="mx-auto max-w-[760px]">
        {loadError && <div role="alert" className="mt-4"><p>{loadError}</p><Button onClick={reload}>Reload chat</Button></div>}
        {view?.nextBefore && <div className="mt-4 flex justify-center"><Button variant="ghost" size="sm" onClick={() => void older()}>Load earlier messages</Button></div>}
        {conversationId && !view && !loadError && <p className="mt-4 text-muted-foreground">Loading chat…</p>}
        {!entries.length && !conversationId && <ChatGreeting participants={participants} />}
        <ChatTranscript entries={entries} workThreads={workThreads} onOpenThread={ports.openThread} onLinkClick={onLinkClick} mentions={transcriptMentions}
          onBranch={conversationId && !remoteHost ? branchFromMessage : undefined}
          onQuickReply={header && !active && !current && !settled && !busy && !pending && !requests.toasts.length && !header.pendingRequests.length && !header.queuedRuns.length
            ? async (reply) => {
              transcript.jumpToLatest();
              await ports.quickReply(reply);
            } : undefined} />
        <ChatRequests {...requests} />
        {active && speaker && !requests.toasts.length && <ChatTyping bot={speaker} thread={current} />}
      </div>
    </div>
    </TranscriptHistory>
    {transcript.newActivity && <Button variant="secondary" size="sm" className="mx-auto mb-3 rounded-full" onClick={transcript.jumpToLatest}>
      <ArrowDown className="size-3.5" aria-hidden="true" />Jump to latest</Button>}
    {/* Each tab has its own composer: here messages go to the chat, in a branch tab straight to that branch. */}
    <div className="mx-auto w-full max-w-[808px] space-y-2 px-4 pb-5 sm:px-6">
      {nextModel && <p role="status" className="break-words text-xs text-muted-foreground">Next message will use {nextModel}</p>}
      {signInProvider && <ThreadSignInCard key={`${signInProvider.kind}:${signInProvider.instanceId}`} provider={signInProvider} retryDisabled={busy || !!pending}
        onRetry={header && !settled && canRetryRun(latestRun) ? () => void ports.retryRun(latestRun, header.queuedRuns.length > 0) : null}
        onOpenSettings={ports.providerSetup?.openProviderSettings} />}
      {failureMessage && !signInProvider && <div role="alert" className="flex flex-wrap items-center justify-between gap-2 text-sm text-destructive">
        <p className="min-w-0 flex-1">{failureMessage}</p>
        {showFailureConfigActions && <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          {direct && isNoraChat(direct.botId) && ports.openBotSettings && (
            <Button type="button" size="sm" variant="outline" className="h-7 text-xs text-foreground" onClick={ports.openBotSettings}>Configure Nora</Button>
          )}
          {ports.providerSetup?.openProviderSettings && (
            <Button type="button" size="sm" variant="outline" className="h-7 text-xs text-foreground" onClick={ports.providerSetup.openProviderSettings}>Open Providers</Button>
          )}
        </div>}
      </div>}
      {deliveryMessage && deliveryMessage !== failureMessage && <p role="alert" className="text-sm text-destructive">{deliveryMessage}</p>}
      {/* Bots answer a chat from their own threads, so their secret prompts surface here, where the user is. */}
      {conversationId && !remoteHost && <>
        <ConnectorAuthPromptStack conversationId={conversationId} />
        <ComputerUseAuthPromptStack conversationId={conversationId} />
        <BrowserPausePromptStack conversationId={conversationId} />
        <SecretPromptStack conversationId={conversationId} />
      </>}
      {endTurn && <div className="flex flex-wrap items-center gap-2">
        {active?.state === "recovering" && <Button type="button" size="sm" variant="outline" disabled={busy}
          onClick={() => void execute({ kind: "reconcile", commandId: crypto.randomUUID(), conversationId: active.conversationId, runId: active.id })}>Check status</Button>}
        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={endTurn}
          aria-label={active?.state === "stopping" ? "End turn that is still stopping" : "End turn whose outcome is unconfirmed"}>End turn</Button>
      </div>}
      {header && <NativeQueue conversationId={header.conversation.id} runs={header.queuedRuns} paused={header.conversation.queuePaused} busy={busy} execute={execute}
        priorityRunId={header.conversation.priorityRunId ?? null}
        canForceSteer={Boolean(active || header.conversation.queuePaused)} />}
      {conversationId && (
        <SharedThreadBar
          sharedThread={sharedThread}
          availableMembers={otherOrgMembers}
          pendingShare={pendingShare}
          canContinueWithNora={Boolean(header && !busy && !settled && !pending && !active)}
          onConfirmShare={() => {
            if (!pendingShare) return;
            const { text: shareText, mentionedMembers } = pendingShare;
            void sharedThread.shareAndPost(shareText, mentionedMembers).then((ok) => {
              if (ok) {
                setPendingShare(null);
                setText("");
              }
            });
          }}
          onCancelShare={() => setPendingShare(null)}
          onContinueWithNora={() => {
            if (!header || sharedThread.unfedMessages.length === 0 || busy || settled || !!pending) return;
            const latestSeq = sharedThread.unfedMessages[sharedThread.unfedMessages.length - 1]?.seq ?? 0;
            const combined = buildContinueWithNoraPrompt(sharedThread.unfedMessages);
            transcript.jumpToLatest();
            void sharedThread.markModelFed(latestSeq);
            void ports.quickReply(combined);
          }}
        />
      )}
      {!hasProviders
        ? remoteHost ? <RemoteAgentSetup runtime={remoteHost} purpose="to chat with its bots" />
          : <ProviderSetupPanel setup={ports.providerSetup} visible={ports.visible} translucent={false} />
        : <ChatComposer inputRef={composer} value={text} disabled={!!pending || settled} canSend={canSend} mentions={mentions} tagSource={tagSource} footer={footer}
          placeholder={settled ? "Reopen this chat to continue" : `Message ${name}`}
          sendLabel={pending ? "Retry saved message" : active
            ? willSteerFollowUp({ followUp: threadPreferences(ports.state.personalization).followUp, nativeSteering: false, active }) ? "Steer message" : "Queue message"
            : "Send message"}
          pending={pending ? { busy, onDiscard: ports.discardPending } : null}
          stop={stoppable && active ? { label: "Stop", disabled: busy,
            onStop: () => void execute({ kind: "interrupt", commandId: crypto.randomUUID(), conversationId: active.conversationId, runId: active.id }) } : null}
          onChange={setText} onSubmit={() => {
            if (!canSend) return;
            if (!pending && conversationId && document.text.trim()) {
              const mentionedMembers = extractMentionedOrgMembers(document.text, otherOrgMembers);
              if (mentionedMembers.length > 0) {
                if (sharedThread.link) {
                  const textToPost = document.text;
                  void sharedThread.postHumanMessage(textToPost, mentionedMembers).then((ok) => {
                    if (ok) setText("");
                  });
                } else {
                  setPendingShare({ text: document.text, mentionedMembers });
                }
                return;
              }
              if (sharedThread.unfedMessages.length > 0 && header) {
                const latestSeq = sharedThread.unfedMessages[sharedThread.unfedMessages.length - 1]?.seq ?? 0;
                const combined = buildContinueWithNoraPrompt(sharedThread.unfedMessages, document.text);
                setText("");
                transcript.jumpToLatest();
                void sharedThread.markModelFed(latestSeq);
                void ports.quickReply(combined);
                return;
              }
            }
            transcript.jumpToLatest();
            void submit();
          }} />}
    </div>
    </div>
    <ChatSidebar bot={direct ? { bot: direct, state: avatarState, reset,
      model: chatModel,
      activeModel: active && conversationId ? activeChatModel(ports.workThreads, conversationId) : null } : null} context={context} connectors={connectorSubject} threads={sidebarThreads}
      work={{ activity, threads: ports.botWorkThreads, onSettleThread: ports.settleThread }} />
    </TabsContent>
    {branchTarget && branchBot && <TabsContent value={tab} className="flex min-h-0 flex-1 flex-col">
      <ChatBranchView key={tab} target={branchTarget} bot={branchBot} chatId={conversationId} composer={chatTabs.composer(tab)}
        onComposerChange={(patch) => chatTabs.updateComposer(tab, patch)} onStarted={(threadId) => chatTabs.markStarted(tab, threadId)}
        onOpenThread={ports.openThread} onLinkClick={onLinkClick} mentions={transcriptMentions} chatWorkspaceName={workingWorkspaceName} /></TabsContent>}
  </section></Tabs>;
}
