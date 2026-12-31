import { RemoteAgentSetup } from "@/components/app/shared/RemoteAgentSetup";
import { useRemoteHost } from "@/components/app/hooks/useRemoteHost";
import { useExperience } from "@/components/app/hooks/useExperience";
import { useThreadAccountConnectorAccess } from "@/components/app/hooks/useThreadAccountConnectorAccess";
import { TranscriptHistory } from "@/components/app/shared/TranscriptHistory";
import type { ComposerEditorHandle } from "@/components/app/types/composerEditor.types";
import { executionFailureMessage } from "@/components/app/logic/executionFailureMessage";
import { ThreadSignInCard } from "@/components/app/panels/conversations/ThreadSignInCard";
import { canRetryRun } from "@/components/app/logic/retryRun";
import { providerNeedingSignIn } from "@/components/app/logic/signInNeed";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useKeybinding } from "@/components/app/hooks/useKeybindings";
import { keybindingMatchesEvent } from "@/components/app/logic/keybindings/keybindingMatching";
import { ArrowUp, ArrowDown, MessageSquareDashed, Settings, Square, User } from "lucide-react";
import { useAccount } from "@/components/app/hooks/useAccount";
import { useActiveOrgMembers } from "@/components/app/hooks/useActiveOrgMembers";
import { useLocalSharedThread } from "@/components/app/hooks/useLocalSharedThread";
import {
  buildContinueWithNoraPrompt,
  extractMentionedOrgMembers,
  memberMentionLabel
} from "@/components/app/logic/organizations/sharedThreadSync";
import type { PendingThreadShare } from "@/components/app/types/sharedThreads.types";
import { SharedThreadBar } from "./SharedThreadBar";
import { mergeNoraSlashCommands, parseNoraSlashCommand } from "@shared/conversations/noraSlashCommands";
import { SideChatDrawer } from "./SideChatDrawer";
import { canForceEndThread, threadStopLabel } from "@/components/app/logic/threadStopControl";
import { willSteerFollowUp } from "@/components/app/logic/followUpSteering";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { NativeComposerAttachments } from "./NativeComposerAttachments";
import { NativeThreadReferences } from "./NativeThreadReferences";
import { NativeComposerConnectors } from "./NativeComposerConnectors";
import { connectorSubjectOf } from "@shared/connectors/access";
import { buildConnectorAccessChoices } from "@/components/app/logic/connectorAccess";
import { NativeThreadReferenceChips } from "./NativeThreadReferenceChips";
import { useComposerAttachments } from "@/components/app/hooks/useComposerAttachments";
import { BackgroundTasksIndicator } from "./BackgroundTasksIndicator";
import { NativeComposerInput } from "./NativeComposerInput";
import { useComposerTagSource } from "@/components/app/hooks/useComposerTagSource";
import { slashCommandsClient } from "@/components/app/clients/slashCommandsClient";
import { supportsSlashCommands } from "@/components/app/logic/slashCommands";
import { VoiceInputButton } from "./VoiceInputButton";
import { useComposerVoiceInput } from "@/components/app/hooks/useComposerVoiceInput";
import { rememberPrompt } from "@/components/app/logic/composer-prompts/promptHistory";
import { selectPromptSuggestion } from "@/components/app/logic/promptSuggestion";
import { useNativeConversationPorts } from "@/components/app/hooks/useNativeConversationPorts";
import { useNativeConversation } from "@/components/app/hooks/useNativeConversation";
import { useSignedOutProviders } from "@/components/app/hooks/useSignedOutProviders";
import { useThreadInsights } from "@/components/app/hooks/useThreadInsights";
import { useThreadInsightsVisibility } from "@/components/app/hooks/useThreadInsightsVisibility";
import { useThreadLinks } from "@/components/app/hooks/useThreadLinks";
import { useMessagePins } from "@/components/app/hooks/useMessagePins";
import { useForkThread } from "@/components/app/hooks/useForkThread";
import { useThreadConnectors } from "@/components/app/hooks/useThreadConnectors";
import { threadConnectorsTarget } from "@/components/app/logic/threadConnectors";
import { useThreadSkills } from "@/components/app/hooks/useThreadSkills";
import { useOnceVisible } from "@/components/app/hooks/useOnceVisible";
import { useTranscriptFollow } from "@/components/app/hooks/useTranscriptFollow";
import { useMcpAppHost } from "@/components/app/hooks/useMcpAppHost";
import { useOutputHost } from "@/components/app/hooks/useOutputHost";
import { useThreadOutputOpener } from "@/components/app/hooks/useThreadOutputOpener";
import { useConnectorSignInRefresh } from "@/components/app/hooks/useConnectorSignInRefresh";
import { roleProfile } from "@shared/personalization/profiles";
import { getGreetingFirstName } from "@/components/app/logic/thread-workspace/greeting";
import { ThreadWorkspacePicker } from "../threads/ThreadWorkspacePicker";
import { ThreadCheckoutPicker } from "../threads/ThreadCheckoutPicker";
import { NativeProviderPicker } from "./NativeProviderPicker";
import { ThreadBackdrop } from "./ThreadBackdrop";
import { showsThreadBackdrop } from "@shared/thread-backdrop/settings";
import { NativeTimeline } from "./NativeTimeline";
import { useTurnUndo } from "@/components/app/hooks/useTurnUndo";
import { NativeRequestStack } from "./NativeRequestStack";
import { ConnectorAuthPromptStack } from "./ConnectorAuthPromptStack";
import { ComputerUseAuthPromptStack } from "./ComputerUseAuthPromptStack";
import { BrowserPausePromptStack } from "./BrowserPausePromptStack";
import { SecretPromptStack } from "./SecretPromptStack";
import { NativeQueue } from "./NativeQueue";
import type { ProviderCapabilities } from "@shared/types/provider/capabilities.types";
import type { ConversationRun, TimelineItem } from "@shared/types/conversation/contracts.types";
import { ThreadInsightsPanel } from "./ThreadInsightsPanel";
import { ThreadContextUsage } from "./ThreadContextUsage";
import { nativeProviderLabel } from "@/components/app/logic/nativeProviderLabel";
import { threadPreferences } from "@shared/personalization/threads";
import { effectiveBots } from "@shared/bots/catalog";
import { botModelRevertSeed, isBotModelOverride } from "@/components/app/logic/botThreads";
import { botConversationState } from "@/components/app/logic/botConversationState";
import { ThreadBotBadge } from "../threads/ThreadBotBadge";
import { ThreadAccessBadge } from "../threads/ThreadAccessBadge";
import { ThreadAdditionalDirectories } from "./ThreadAdditionalDirectories";
import { BotAvatar } from "@/components/app/shared/BotAvatar";
import { NoraGlyph } from "@/components/app/shared/NoraGlyph";
import { ProviderSetupPanel } from "./ProviderSetupPanel";
import { UsageLimitHandoverDialog } from "@/components/app/dialogs/UsageLimitHandoverDialog";
import { useUsageLimitHandover } from "@/components/app/hooks/useUsageLimitHandover";
import { USAGE_LIMIT_HANDOVER_INSTRUCTION } from "@/components/app/logic/usageLimitHandover";

const NO_ITEMS: readonly TimelineItem[] = [];
const NO_RUNS: readonly ConversationRun[] = [];

export function NativeConversationPanel() {
  const work = useExperience() === "work";
  const ports = useNativeConversationPorts();
  // Skills, connectors, prompts and files are all this computer's own, so threads on another one go without them here.
  const remoteHost = useRemoteHost();
  const { client, document, workspace, runtime, setText, setBinding, submit, execute } = ports;
  const issueSource = useMemo(() => {
    const projectId = workspace.kind === "personal" ? undefined : workspace.id;
    const forge = ports.threadForge;
    return projectId && workspace.workspace.versionControl !== "none" && forge && ports.visible
      ? { projectId, read: () => forge.readIssues(projectId) } : undefined;
  }, [workspace.id, workspace.kind, workspace.workspace.versionControl, ports.threadForge, ports.visible]);
  const conversationId = document.target.kind === "thread" ? document.target.conversationId : null;
  const { view, error: loadError, older, reload } = useNativeConversation({ client, conversationId });
  const composer = useRef<ComposerEditorHandle>(null);
  const conversationRef = useRef<HTMLElement>(null);
  const insightsVisibility = useThreadInsightsVisibility(conversationRef);
  const [capabilities, setCapabilities] = useState<ProviderCapabilities | null>(null);
  const [pickerTriggers, setPickerTriggers] = useState({ model: 0, policy: 0, effort: 0 });
  const [sideChatOpen, setSideChatOpen] = useState(false);
  const [sideChatPrompt, setSideChatPrompt] = useState<{ id: number; text: string } | null>(null);
  const sideChatCounterRef = useRef(0);
  const openModelPickerBinding = useKeybinding("composer-open-model-picker");
  const openEffortPickerBinding = useKeybinding("composer-open-effort-picker");
  const openModePickerBinding = useKeybinding("composer-open-mode-picker");
  const sendAndNewThreadBinding = useKeybinding("composer-send-and-new-thread");
  const header = view?.header;
  const transcript = useTranscriptFollow(view?.items);
  const onLinkClick = useThreadLinks(header?.conversation.workspace.path ?? workspace.workspace.path);
  const insights = useThreadInsights({ header, items: view?.items ?? NO_ITEMS, workspace, hasOlderHistory: !!view?.nextBefore, forge: ports.threadForge, visible: ports.visible });
  const providerLabel = header ? nativeProviderLabel(ports.state.providers, header.conversation.provider) : null;
  const pins = useMessagePins({ conversation: header?.conversation ?? null, items: view?.items ?? NO_ITEMS, execute, scrollRef: transcript.ref,
    hasOlderHistory: !!view?.nextBefore, loadOlder: older, onNavigate: transcript.pauseFollowing });
  const { isPinned, toggle: togglePin } = pins;
  const turnUndo = useTurnUndo({ conversationId: header?.conversation.id ?? null, items: view?.items ?? NO_ITEMS, runs: view?.runHistory.runs ?? NO_RUNS, execute });
  const hasThread = !!header;
  const pinControls = useMemo(() => hasThread ? { isPinned, toggle: togglePin } : undefined, [hasThread, isPinned, togglePin]);
  const canFork = !!header && !!capabilities?.fork && !!header.conversation.nativeConversationId && !header.conversation.group && !header.conversation.direct;
  const fork = useForkThread(header?.conversation.id ?? null, canFork, ports.forkThread);
  // Restored tabs stay mounted while hidden; each discovery starts a provider runtime, so only shown threads discover.
  const discover = useOnceVisible(ports.visible) && !remoteHost;
  // Drafts discover too, so the composer shows the runtime's connectors before the first message.
  const connectorTarget = threadConnectorsTarget(header?.conversation ?? null,
    { provider: document.provider ?? null, readyBinding: runtime.readyBinding, workspace: workspace.workspace });
  const slashProvider = connectorTarget?.provider ?? null;
  const slashWorkspacePath = connectorTarget?.workspace.path ?? workspace.workspace.path;
  const slashNativeConversationId = header?.conversation.nativeConversationId ?? null;
  const canCompactThread = Boolean(capabilities?.compaction && header?.conversation.nativeConversationId);
  const slashCommandSource = useMemo(() => {
    const providerKind = slashProvider?.kind ?? "claude";
    const instanceId = slashProvider?.instanceId ?? "local";
    const canFetchProvider = Boolean(!remoteHost && slashProvider && supportsSlashCommands(slashProvider.kind));
    return {
      conversationId: conversationId ?? undefined,
      providerKind,
      instanceId,
      workspacePath: slashWorkspacePath,
      nativeConversationId: slashNativeConversationId,
      read: async () => {
        const providerEntries = canFetchProvider
          ? await slashCommandsClient.list({
              conversationId: conversationId ?? undefined,
              providerKind,
              instanceId,
              workspacePath: slashWorkspacePath,
              nativeConversationId: slashNativeConversationId
            })
          : [];
        return mergeNoraSlashCommands(providerEntries, { canCompact: canCompactThread });
      }
    };
  }, [canCompactThread, conversationId, remoteHost, slashProvider, slashWorkspacePath, slashNativeConversationId]);
  const connectorProviderLabel = connectorTarget ? nativeProviderLabel(ports.state.providers, connectorTarget.provider) : null;
  const accountConnectorAccess = useThreadAccountConnectorAccess(header?.conversation ?? null);
  const connectors = useThreadConnectors(client, discover && connectorTarget && connectorProviderLabel !== null
    ? { conversation: connectorTarget, providerLabel: connectorProviderLabel, accountConnectors: accountConnectorAccess } : null);
  const skills = useThreadSkills(client, discover && header ? { conversation: header.conversation, items: view?.items ?? NO_ITEMS } : null);
  useConnectorSignInRefresh(header?.conversation.id ?? null, view?.items ?? NO_ITEMS, connectors);
  const active = header?.activeRuns[0];
  const latestRun = view?.runHistory.runs.at(-1) ?? null;
  const executionFailure = active ? active.failure : latestRun ? (latestRun.state === "failed" ? latestRun.failure : null) : ports.latestFailure;
  const bots = useMemo(() => effectiveBots(ports.state.personalization.bots, workspace.id, ports.state.sharedBots),
    [ports.state.personalization.bots, ports.state.sharedBots, workspace.id]);
  const currentBot = header?.conversation.bot ?? null;
  // The same subject main uses for the run: an existing thread's, or the workspace a draft will be created in.
  const connectorSubject = useMemo(() => connectorSubjectOf(header?.conversation ?? { workspace: workspace.workspace }),
    [header?.conversation, workspace.workspace]);
  const connectorChoices = useMemo(() => buildConnectorAccessChoices(ports.state), [ports.state]);
  // "Use the bot's model": reopen the model picker set to the bot's saved model; the next send switches with the usual handoff.
  const [botModelRevert, setBotModelRevert] = useState(0);
  const threadProvider = header?.conversation.provider ?? (conversationId ? document.provider : document.pending?.create?.provider) ?? null;
  const threadProviderKey = JSON.stringify(threadProvider);
  useEffect(() => { setBotModelRevert(0); }, [threadProviderKey]);
  const canChangeModel = !!header && !header.activeRuns.length && !header.queuedRuns.length && !header.pendingRequests.length && !header.backgroundTasks.length && !runtime.busy && !document.pending && !header.conversation.archivedAt;
  const modelLockReason = !!header && !header.activeRuns.length && !header.queuedRuns.length && !header.pendingRequests.length && header.backgroundTasks.length > 0 && !runtime.busy && !document.pending && !header.conversation.archivedAt
    ? "stop background tasks to change" : undefined;
  const botModelSeed = currentBot && threadProvider ? botModelRevertSeed(currentBot, threadProvider) : null;
  const usageLimitHandover = useUsageLimitHandover({
    conversationId,
    viewLoaded: Boolean(view),
    visible: ports.visible,
    canChangeProvider: canChangeModel,
    hasActiveRun: Boolean(active),
    latestRun,
    currentProvider: header?.conversation.provider ?? null,
    providers: ports.state.providers,
    agentCatalog: ports.providerSetup?.agentCatalog
  });
  const { openThread } = ports;
  const resolveBot = useMemo(() => (nameOrId: string) => {
    const wanted = nameOrId.trim().toLocaleLowerCase();
    const found = bots.find(({ bot }) => bot.id === wanted) ?? bots.find(({ bot }) => bot.name.toLocaleLowerCase() === wanted);
    return found ? { name: found.bot.name, avatar: found.bot.avatar } : null;
  }, [bots]);
  const account = useAccount();
  const currentUserId = account.status === "signed-in" ? account.user.id : null;
  const orgMembers = useActiveOrgMembers(Boolean(conversationId));
  const otherOrgMembers = useMemo(
    () => (currentUserId ? orgMembers.members.filter((member) => member.userId !== currentUserId) : orgMembers.members),
    [orgMembers.members, currentUserId]
  );
  const sharedThread = useLocalSharedThread({
    conversationId,
    title: header?.conversation.title ?? "Shared thread",
    bot: currentBot ? { name: currentBot.name, avatar: currentBot.avatar } : null,
    ownerName: ports.userDisplayName ?? "Owner",
    items: view?.items ?? NO_ITEMS
  });
  const [pendingShare, setPendingShare] = useState<PendingThreadShare | null>(null);
  useEffect(() => { setPendingShare(null); }, [conversationId]);
  useEffect(() => {
    if (ports.visible && sharedThread.thread && sharedThread.thread.unreadCount > 0) {
      void sharedThread.markRead();
    }
  }, [ports.visible, sharedThread.thread?.unreadCount, sharedThread.markRead]);

  const tagSource = useComposerTagSource();
  // Nora threads suggest bots + active org teammates; bot threads still allow @mentioning teammates.
  const mentionOptions = useMemo(() => {
    const botItems = currentBot
      ? []
      : bots.map(({ bot }) => ({
          id: bot.id,
          name: bot.name,
          detail: bot.role || undefined,
          kind: "bot" as const,
          icon: <BotAvatar avatar={bot.avatar} size={20} />
        }));
    const memberItems = conversationId
      ? otherOrgMembers.map((member) => ({
          id: `member:${member.userId}`,
          name: memberMentionLabel(member),
          detail: member.email ?? "Teammate",
          kind: "member" as const,
          icon: <User className="size-4 shrink-0 text-primary" aria-hidden="true" />
        }))
      : [];
    return [...botItems, ...memberItems];
  }, [bots, currentBot, conversationId, otherOrgMembers]);
  const role = header?.conversation.role?.selection ?? document.role;
  const profile = role && !currentBot ? roleProfile(role) : null;
  const firstName = getGreetingFirstName(ports.userDisplayName);
  const pending = document.pending;
  const busy = runtime.busy;
  const settled = !!header?.conversation.archivedAt;
  const attachments = document.attachments ?? [];
  const attachmentInput = useComposerAttachments({ attachments, disabled: !!remoteHost || !!pending || settled || busy, onAdd: ports.addAttachments });
  const references = document.threadReferences ?? [];
  const hasContent = !!document.text.trim() || attachments.length > 0 || references.length > 0;
  const canSend = !attachmentInput.saving && !busy && !settled && (!conversationId || !!header)
    && (!!pending || (!!runtime.readyBinding && hasContent));
  const showStop = !attachmentInput.saving && !!active && !canForceEndThread(active.state) && !pending && !hasContent;
  const steerFollowUp = willSteerFollowUp({
    followUp: threadPreferences(ports.state.personalization).followUp,
    nativeSteering: !!capabilities?.steering,
    active,
    hasPendingRequests: !!header?.pendingRequests.length
  });
  const sendLabel = pending ? "Retry saved instruction" : active ? steerFollowUp ? "Steer instruction" : "Queue instruction" : "Send instruction";
  const stopLabel = active ? threadStopLabel(active.state) : "Stop turn";
  const actionLabel = showStop ? stopLabel : busy ? "Sending instruction" : sendLabel;
  const stopTurn = active ? () => void execute({ kind: "interrupt", commandId: crypto.randomUUID(), conversationId: active.conversationId, runId: active.id }) : null;
  const endTurn = active && canForceEndThread(active.state) ? stopTurn : null;
  const send = (): void => {
    if (!pending) {
      const noraCommand = parseNoraSlashCommand(document.text);
      if (noraCommand.kind === "side-chat") {
        setText("");
        setSideChatOpen(true);
        if (noraCommand.prompt) {
          sideChatCounterRef.current += 1;
          setSideChatPrompt({ id: sideChatCounterRef.current, text: noraCommand.prompt });
        }
        return;
      }
      if (noraCommand.kind === "compact") {
        if (canCompactThread && !busy && !settled) {
          setText("");
          void ports.compact();
        }
        return;
      }
      if (noraCommand.kind === "new-thread") {
        setText("");
        ports.openNewThread?.();
        return;
      }
      if (noraCommand.kind === "model-picker") {
        setText("");
        setPickerTriggers((current) => ({ ...current, model: current.model + 1 }));
        return;
      }
    }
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
        rememberPrompt(document.text);
        void sharedThread.markModelFed(latestSeq);
        void ports.quickReply(combined);
        return;
      }
    }
    transcript.jumpToLatest();
    rememberPrompt(pending?.submit.instruction ?? document.text);
    void submit();
  };
  const confirmShare = (): void => {
    if (!pendingShare) return;
    const { text, mentionedMembers } = pendingShare;
    void sharedThread.shareAndPost(text, mentionedMembers).then((ok) => {
      if (ok) {
        setPendingShare(null);
        setText("");
      }
    });
  };
  const continueWithNora = (): void => {
    if (!header || sharedThread.unfedMessages.length === 0 || busy || settled || !!pending) return;
    const latestSeq = sharedThread.unfedMessages[sharedThread.unfedMessages.length - 1]?.seq ?? 0;
    const combined = buildContinueWithNoraPrompt(sharedThread.unfedMessages);
    transcript.jumpToLatest();
    void sharedThread.markModelFed(latestSeq);
    void ports.quickReply(combined);
  };
  const sideChatRecentMessages = useMemo(
    () => (view?.items ?? NO_ITEMS)
      .filter((item): item is Extract<TimelineItem, { kind: "message" }> => item.kind === "message")
      .slice(-6)
      .map((item) => ({ role: item.role, text: item.chatText ?? item.text })),
    [view?.items]
  );
  const voice = useComposerVoiceInput({ value: document.text, disabled: !!pending || settled, inputRef: composer, onChange: setText });
  const chooseStarter = (text: string): void => { setText(text); composer.current?.focus(); };
  const mcpApps = useMcpAppHost(client, header ? { id: header.conversation.id, environmentId: header.conversation.workspace.environmentId } : null, chooseStarter);
  const toolOutputs = useOutputHost(client, header?.conversation.id ?? null);
  const openOutput = useThreadOutputOpener(header?.conversation.workspace.path ?? workspace.workspace.path, toolOutputs);
  const access = header?.conversation.workspace.access ?? workspace.workspace.access;
  const accessMutable = !!header && !header.conversation.group && !header.conversation.direct && header.conversation.source?.kind !== "workflow";
  const canToggleAccess = accessMutable && !active && !header.queuedRuns.length && !busy && !pending;
  const toggleAccess = accessMutable
    ? () => void execute({ kind: "set-access", commandId: crypto.randomUUID(), conversationId: header.conversation.id,
      access: header.conversation.workspace.access === "read" ? "write" : "read" })
    : undefined;
  const additionalDirs = header?.conversation.additionalDirectories ?? document.additionalDirectories ?? [];
  const showAdditionalDirs = !remoteHost && Boolean(capabilities?.additionalDirectories) && !header?.conversation.group && !header?.conversation.direct && header?.conversation.source?.kind !== "workflow";
  const catalogSource = useMemo(() => ({ client, workspace: workspace.workspace }), [client, workspace.workspace]);
  const updateAdditionalDirs = (next: readonly string[]): void => {
    if (header) {
      void execute({ kind: "set-additional-directories", commandId: crypto.randomUUID(), conversationId: header.conversation.id, additionalDirectories: [...next] });
    } else {
      ports.setAdditionalDirectories(next);
    }
  };
  // Only a new thread waits for sign-in here; an existing one keeps its composer and says which provider stopped it.
  const signedOutProviders = useSignedOutProviders(catalogSource, ports.visible && !conversationId && !remoteHost);
  const signInProvider = providerNeedingSignIn({ failure: executionFailure, binding: threadProvider, workThreads: ports.workThreads, providers: ports.state.providers });
  const failureMessage = executionFailure ? executionFailureMessage(executionFailure) : null;
  const deliveryMessage = runtime.error ?? ports.storageError ?? (pending && !busy
    ? "Delivery of this instruction wasn't confirmed. Retry to send it, or discard it to unlock this thread." : null);
  return <div className="flex min-h-0 min-w-0 flex-1 flex-row overflow-hidden">
  <section ref={conversationRef} className={cn("thread-conversation relative isolate flex min-h-0 min-w-0 flex-1 flex-col", !conversationId && "justify-center pb-[12vh]")} aria-label={conversationId ? "Thread" : "New thread"}
    data-thread-insights={header ? insightsVisibility.expanded ? "expanded" : "collapsed" : undefined}>
    {ports.threadBackdrop && showsThreadBackdrop(ports.threadBackdrop, !!conversationId) && <ThreadBackdrop variant={conversationId ? "conversation" : "greeting"} working={!!active || !!pending} />}
    {/* A new thread sizes the transcript to its greeting so the composer sits directly beneath it. */}
    <div className={cn("relative flex min-h-0 flex-col", conversationId ? "flex-1" : "flex-initial")}>
    {header && providerLabel !== null && <ThreadInsightsPanel header={header} providerLabel={providerLabel} connectors={connectors} skills={skills} changes={insights.changes} subagents={insights.subagents} outputs={insights.outputs} webSources={insights.webSources} branch={insights.branch} pins={pins} expanded={insightsVisibility.expanded} compact={insightsVisibility.compact} busy={busy}
      canSettle={!active && !header.queuedRuns.length} hasOlderHistory={!!view?.nextBefore}
      onToggle={insightsVisibility.toggle} onLoadHistory={() => void older()} onOpenOutput={openOutput}
      onSettleChange={() => void execute({ kind: settled ? "unarchive" : "archive", commandId: crypto.randomUUID(), conversationId: header.conversation.id })}
      accessToggle={toggleAccess ? { disabled: !canToggleAccess, onToggle: toggleAccess } : undefined} />}
    <TranscriptHistory scrollRef={transcript.ref} onNavigate={transcript.pauseFollowing} className={!conversationId ? "flex-initial" : undefined}>
    <div className={cn("thread-transcript min-h-0 overflow-y-auto overscroll-contain pl-10 pr-5 py-7", conversationId ? "flex-1" : "flex-initial")} ref={transcript.ref}
      onWheel={transcript.onWheel} onScroll={transcript.onScroll}>
      <div className="mx-auto max-w-[800px] space-y-5 text-[14px]">
        {loadError && <div role="alert"><p>{loadError}</p><Button onClick={reload}>Reload thread</Button></div>}
        {view?.nextBefore && <Button variant="ghost" onClick={() => void older()}>Load older messages</Button>}
        {conversationId && !view && !loadError && <p className="text-muted-foreground">Loading thread…</p>}
        {view && <NativeTimeline items={view.items} runs={view.runHistory.runs} onLinkClick={onLinkClick} connectors={connectors} mentions={mentionOptions}
          resolveBot={resolveBot} onOpenThread={openThread} mcpApps={mcpApps} toolOutputs={toolOutputs} onOpenOutput={openOutput} pins={pinControls} fork={fork.controls} turnUndo={turnUndo}
          onQuickReply={header && !active && !settled && !busy && !pending && !header.pendingRequests.length && !header.queuedRuns.length
            ? async (reply) => {
              transcript.jumpToLatest();
              await ports.quickReply(reply);
            } : undefined} />}
        {!conversationId && <div className="mx-auto flex w-full flex-col items-center gap-7 pb-2 text-center">
          <NoraGlyph className="size-10" />
          <h1 className="text-3xl font-medium tracking-tight sm:text-4xl">What would you like to work on in <span className="text-primary">{workspace.name}</span>{firstName && <>, <span className="whitespace-nowrap text-primary">{firstName}</span></>}?</h1>
          <div className="flex flex-wrap justify-center gap-2">{profile?.starters.map((starter) => <Button key={starter.label} variant="outline" className="h-auto max-w-full rounded-full px-4 py-2 text-left font-normal whitespace-normal"
            disabled={!!pending} onClick={() => chooseStarter(starter.prompt)}>{starter.label}</Button>)}</div>
        </div>}
      </div>
    </div>
    </TranscriptHistory>
    </div>
    {transcript.newActivity && <Button variant="secondary" size="sm" className="mx-auto mb-3 rounded-full" onClick={transcript.jumpToLatest}><ArrowDown className="size-3.5" aria-hidden="true" />Jump to latest</Button>}
    <div className="thread-composer">
    <div className="mx-auto w-full max-w-[848px] space-y-3 px-4 pb-5 sm:px-6">
      {header && <BackgroundTasksIndicator tasks={header.backgroundTasks} busy={busy}
        onStopTask={(taskId) => execute({ kind: "stop-background-task", commandId: crypto.randomUUID(), conversationId: header.conversation.id, ...(taskId ? { taskId } : {}) })} />}
      {header && <NativeRequestStack key={header.conversation.id} requests={header.pendingRequests} busy={busy} visible={ports.visible} onRespond={(requestId, response) => execute({ kind: "respond", commandId: crypto.randomUUID(), conversationId: header.conversation.id, requestId, response })} />}
      {conversationId && !remoteHost && <>
        <ConnectorAuthPromptStack conversationId={conversationId} />
        <ComputerUseAuthPromptStack conversationId={conversationId} />
        <BrowserPausePromptStack conversationId={conversationId} />
        <SecretPromptStack conversationId={conversationId} />
      </>}
      {endTurn && <div className="flex flex-wrap items-center gap-2">
        {active?.state === "recovering" && <Button type="button" size="sm" variant="outline" disabled={busy}
          onClick={() => void execute({ kind: "reconcile", commandId: crypto.randomUUID(), conversationId: active.conversationId, runId: active.id })}>Check native status</Button>}
        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={endTurn}
          aria-label={active?.state === "stopping" ? "End turn that is still stopping" : "End turn whose outcome is unconfirmed"}>End turn</Button>
      </div>}
      {voice.error && <p role="alert" className="text-sm text-destructive">{voice.error}</p>}
      {fork.error && <p role="alert" className="text-sm text-destructive">{fork.error}</p>}
      {signInProvider && <ThreadSignInCard key={`${signInProvider.kind}:${signInProvider.instanceId}`} provider={signInProvider} retryDisabled={busy || !!pending}
        onRetry={header && !settled && canRetryRun(latestRun) ? () => void ports.retryRun(latestRun, header.queuedRuns.length > 0) : null}
        onOpenSettings={ports.providerSetup?.openProviderSettings} />}
      {failureMessage && !signInProvider && <div role="alert" className="flex flex-wrap items-center justify-between gap-2 text-sm text-destructive">
        <p className="min-w-0 flex-1">{failureMessage}</p>
        {usageLimitHandover.canOfferHandover && (
          <Button type="button" size="sm" variant="outline" className="h-7 shrink-0 text-xs text-foreground" onClick={usageLimitHandover.openDialog}>Switch provider</Button>
        )}
        {ports.state.providers.length > 0 && (executionFailure?.code === "provider" || executionFailure?.code === "authentication") && ports.providerSetup?.openProviderSettings && (
          <Button type="button" size="sm" variant="outline" className="h-7 shrink-0 text-xs text-foreground" onClick={ports.providerSetup.openProviderSettings}>Open Providers</Button>
        )}
      </div>}
      {deliveryMessage && deliveryMessage !== failureMessage && <p role="alert" className="text-sm text-destructive">{deliveryMessage}</p>}
      {conversationId && !remoteHost && (
        <SharedThreadBar
          sharedThread={sharedThread}
          availableMembers={otherOrgMembers}
          pendingShare={pendingShare}
          canContinueWithNora={Boolean(header && !busy && !settled && !pending && !active)}
          onConfirmShare={confirmShare}
          onCancelShare={() => setPendingShare(null)}
          onContinueWithNora={continueWithNora}
        />
      )}
      {!ports.state.providers.length || signedOutProviders.length ? remoteHost
        ? <RemoteAgentSetup runtime={remoteHost} purpose="to start threads there" />
        : <ProviderSetupPanel setup={ports.providerSetup} visible={ports.visible} translucent={!conversationId} signedOut={signedOutProviders} /> : <div>
      {header && <NativeQueue conversationId={header.conversation.id} runs={header.queuedRuns} paused={header.conversation.queuePaused} busy={busy} execute={execute}
        priorityRunId={header.conversation.priorityRunId ?? null}
        canForceSteer={Boolean(active || header.conversation.queuePaused)}
        steerTarget={capabilities?.steering && active?.state === "running" && active.nativeTurnId && !header.pendingRequests.length && !header.queuedRuns.some((run) => run.steering === "pending") ? active.id : null} />}
      <form className={cn("relative space-y-2 rounded-lg border p-3 shadow-sm focus-within:ring-1 focus-within:ring-ring/30",
        // A new thread's composer lets the pixel terrain show through faintly.
        conversationId ? "bg-card" : "bg-card/80 backdrop-blur-sm")} onSubmit={(event) => { event.preventDefault(); send(); }}
        onKeyDownCapture={(event: KeyboardEvent<HTMLFormElement>) => {
          if (keybindingMatchesEvent(openModelPickerBinding, event.nativeEvent)) {
            event.preventDefault(); event.stopPropagation();
            setPickerTriggers((current) => ({ ...current, model: current.model + 1 }));
            return;
          }
          if (keybindingMatchesEvent(openEffortPickerBinding, event.nativeEvent)) {
            event.preventDefault(); event.stopPropagation();
            setPickerTriggers((current) => ({ ...current, effort: current.effort + 1 }));
            return;
          }
          if (keybindingMatchesEvent(openModePickerBinding, event.nativeEvent)) {
            event.preventDefault(); event.stopPropagation();
            setPickerTriggers((current) => ({ ...current, policy: current.policy + 1 }));
            return;
          }
          if (keybindingMatchesEvent(sendAndNewThreadBinding, event.nativeEvent)) {
            event.preventDefault(); event.stopPropagation();
            if (canSend) {
              send();
              ports.openNewThread?.();
            }
          }
        }}
        onDragOver={(event) => { if (event.dataTransfer.types.includes("Files")) { event.preventDefault(); event.dataTransfer.dropEffect = remoteHost || pending || settled || busy || attachmentInput.saving ? "none" : "copy"; } }}
        onDrop={(event) => { if (event.dataTransfer.files.length) { event.preventDefault(); void attachmentInput.addFiles(Array.from(event.dataTransfer.files)); } }}>
        <NativeComposerInput inputRef={composer} value={pending?.submit.instruction ?? document.text} disabled={!!pending || settled}
          trailingAction={ports.openThreadSettings ? <Button type="button" variant="ghost" size="icon" className="absolute right-0 top-0 z-10 size-7 text-muted-foreground"
            aria-label="Open thread settings" tooltip="Thread settings" onClick={ports.openThreadSettings}><Settings className="size-4" aria-hidden="true" /></Button> : undefined}
          placeholder={settled ? "Reopen this settled thread to continue" : active ? "Queue your next instruction…" : "Ask, plan, or start something…"}
          suggestion={hasContent || attachmentInput.saving || busy || pending || loadError || runtime.error ? null : selectPromptSuggestion(view, capabilities)}
          onFiles={remoteHost ? undefined : (files) => void attachmentInput.addFiles(files)} onChange={setText} onSubmit={send} mentions={mentionOptions.length > 0 ? mentionOptions : undefined} tagSource={tagSource} issueSource={issueSource} slashCommandSource={slashCommandSource} />
        <NativeComposerAttachments attachments={attachments} disabled={!!pending || settled || busy} unavailable={!!remoteHost} saving={attachmentInput.saving}
          error={attachmentInput.error} onFiles={(files) => void attachmentInput.addFiles(files)} onRemove={ports.removeAttachment}
          trailingAction={<>
            <NativeThreadReferences references={references} choices={ports.referenceChoices} disabled={!!pending || settled || busy || attachmentInput.saving}
              onAttach={ports.addThreadReference} />
            {/* Group and direct chats run on Nora's coordinators, which get no connectors. */}
            {!remoteHost && !header?.conversation.group && !header?.conversation.direct && <NativeComposerConnectors disabled={settled} subject={connectorSubject} accessChoices={connectorChoices} providerConnectors={connectors} />}
          </>} />
        <NativeThreadReferenceChips references={references} disabled={!!pending || settled || busy || attachmentInput.saving} onRemove={ports.removeThreadReference} />
        <div className="flex flex-wrap items-center gap-1 border-t pt-2">
          {header && currentBot && <ThreadBotBadge bot={currentBot} state={botConversationState(header, view?.items ?? NO_ITEMS, executionFailure)}
            modelOverride={isBotModelOverride(currentBot, header.conversation.provider)}
            onUseBotModel={canChangeModel && botModelSeed && !botModelRevert ? () => setBotModelRevert((value) => value + 1) : undefined} />}
          <ThreadWorkspacePicker workspace={workspace} workspaces={ports.state.workspaces} disabled={!!conversationId || !!pending || busy} onSelect={ports.selectWorkspace} />
          {!work && <ThreadCheckoutPicker workspace={ports.baseWorkspace} selectedCheckoutId={workspace.workspace.checkoutId} disabled={!!conversationId || !!pending || busy}
            onSelect={ports.selectCheckout} onCreateWorktree={ports.createWorktree} />}
          <ThreadAccessBadge access={access} disabled={!canToggleAccess} onToggle={toggleAccess} />
          {!work && showAdditionalDirs && <ThreadAdditionalDirectories primaryPath={header?.conversation.workspace.path ?? workspace.workspace.path}
            directories={additionalDirs} disabled={settled || busy || !!pending} onChange={updateAdditionalDirs} />}
          {!work && <span className="ml-auto truncate px-2 text-xs text-muted-foreground" title={remoteHost ? `Runs on ${remoteHost.name}` : workspace.workspace.environmentId}>{remoteHost?.name ?? workspace.workspace.environmentId}</span>}
        </div>
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0 flex-1"><NativeProviderPicker key={`${workspace.id}:${workspace.workspace.checkoutId}:${threadProviderKey}:${botModelRevert}`} state={ports.state} workspace={workspace} client={client}
            allowChange={canChangeModel} lockReason={modelLockReason} pickerTriggers={pickerTriggers}
            initial={botModelRevert && botModelSeed ? botModelSeed : document.provider} inheritedBinding={ports.inheritedBinding} locked={threadProvider} onBinding={setBinding} onCapabilities={setCapabilities} /></div>
          <ThreadContextUsage header={header ?? null} capabilities={capabilities} ready={!busy && !pending && !settled} compact={ports.compact} client={client} />
          <Button type="button" variant={sideChatOpen ? "secondary" : "ghost"} size="icon" className="size-8 shrink-0 rounded-md text-muted-foreground"
            aria-label="Toggle side chat" tooltip="Side chat (/btw)" onClick={() => setSideChatOpen((open) => !open)}>
            <MessageSquareDashed className="size-4" aria-hidden="true" />
          </Button>
          <VoiceInputButton voice={voice} className="rounded-md" />
          {stopTurn && !endTurn && !showStop && <Button type="button" variant="outline" size="icon" className="shrink-0 rounded-md"
            aria-label={stopLabel} tooltip={stopLabel} disabled={busy} onClick={stopTurn}><Square className="size-3.5 fill-current" aria-hidden="true" /></Button>}
          {pending && <Button type="button" variant="outline" size="sm" className="shrink-0 rounded-md" disabled={busy}
            aria-label="Discard saved instruction" onClick={ports.discardPending}>Discard</Button>}
          <Button type={showStop ? "button" : "submit"} size={pending ? "sm" : "icon"} className="shrink-0 rounded-md" disabled={showStop ? busy : !canSend}
            onClick={showStop ? stopTurn ?? undefined : undefined}
            aria-label={actionLabel}>
            {showStop ? <Square className="size-3.5 fill-current" aria-hidden="true" /> : pending ? "Retry saved instruction" : <ArrowUp className="size-4" aria-hidden="true" />}</Button>
        </div>
      </form>
      </div>}
    </div>
    </div>
  </section>
  <SideChatDrawer
    open={sideChatOpen}
    client={client}
    parentConversationId={conversationId}
    parentTitle={header?.conversation.title ?? null}
    workspace={header?.conversation.workspace ?? workspace.workspace}
    provider={threadProvider ?? runtime.readyBinding}
    role={role}
    recentMessages={sideChatRecentMessages}
    pendingPrompt={sideChatPrompt}
    onConsumePendingPrompt={() => setSideChatPrompt(null)}
    onPromoteToThread={openThread}
    onClose={() => setSideChatOpen(false)}
  />
  {header && (
    <UsageLimitHandoverDialog
      open={usageLimitHandover.open}
      failure={usageLimitHandover.failure}
      currentProvider={header.conversation.provider}
      alternatives={usageLimitHandover.alternatives}
      allProviders={ports.state.providers}
      state={ports.state}
      workspace={workspace}
      client={client}
      onDismiss={usageLimitHandover.dismissDialog}
      onOpenProviderSettings={ports.providerSetup?.openProviderSettings}
      onHandover={async (nextProvider) => {
        await ports.handoverProvider(header.conversation.provider, nextProvider, USAGE_LIMIT_HANDOVER_INSTRUCTION);
        usageLimitHandover.markHandled();
        transcript.jumpToLatest();
      }}
    />
  )}
  </div>;
}
