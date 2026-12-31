import { bindingModelName, modelName } from "@shared/providers/modelName";
import { TranscriptHistory } from "@/components/app/shared/TranscriptHistory";
import { useMemo, useRef } from "react";
import { ArrowDown, SquareArrowOutUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useChatModel } from "@/components/app/hooks/useChatModel";
import { useComposerTagSource } from "@/components/app/hooks/useComposerTagSource";
import { useNativeConversationPorts } from "@/components/app/hooks/useNativeConversationPorts";
import { useNativeConversation } from "@/components/app/hooks/useNativeConversation";
import { useThreadLinks } from "@/components/app/hooks/useThreadLinks";
import { useChatTranscript } from "@/components/app/hooks/useChatTranscript";
import { buildBranchTimeline } from "@/components/app/logic/chatBranchTimeline";
import { willSteerFollowUp } from "@/components/app/logic/followUpSteering";
import { threadPreferences } from "@shared/personalization/threads";
import { useChatThreadSend } from "@/components/app/hooks/useChatThreadSend";
import { SpeakerAvatar } from "@/components/app/shared/SpeakerAvatar";
import { ChatTranscript } from "./ChatTranscript";
import { ChatTyping } from "./ChatTyping";
import { ConnectorAuthPromptStack } from "@/components/app/panels/conversations/ConnectorAuthPromptStack";
import { ChatRequests } from "./ChatRequests";
import { ChatComposer } from "./ChatComposer";
import { ChatBranchInfoPanel } from "./ChatBranchInfoPanel";
import { isNoraChat } from "@shared/bots/noraChat";
import { NativeQueue } from "@/components/app/panels/conversations/NativeQueue";
import { ProviderSetupPanel } from "@/components/app/panels/conversations/ProviderSetupPanel";
import type { ComposerEditorHandle } from "@/components/app/types/composerEditor.types";
import type { ChatBranchViewProps, ChatWorkThread } from "@/components/app/types/chatPanels.types";

const NO_THREADS: ReadonlyMap<string, ChatWorkThread> = new Map();

/**
 * A branch of a chat: one work thread read and written like the chat itself, so you can keep several conversations going with
 * a bot without each one carrying the others' context. A draft branch has no thread yet; its first message starts one.
 */
export function ChatBranchView({ target, bot, chatId, composer, onComposerChange, onStarted, onOpenThread, onLinkClick, mentions, chatWorkspaceName }: ChatBranchViewProps) {
  const { client, workspace, state, visible, providerSetup, openBotSettings } = useNativeConversationPorts();
  const hasProviders = state.providers.length > 0;
  const thread = target.kind === "thread" ? target.thread : null;
  const draftModel = useChatModel(workspace.id, thread ? null : bot.botId);
  const conversationId = thread?.id ?? (target.kind === "draft" ? target.draft.threadId : null);
  const { view, error: loadError, older, reload } = useNativeConversation({ client, conversationId });
  const provider = view?.header.conversation.provider;
  const branchModel = thread ? modelName(thread.model, thread.providerKind) : draftModel;
  const author = useMemo(() => ({ kind: "bot" as const, botId: bot.botId, name: bot.name, avatar: bot.avatar }), [bot]);
  const entries = useMemo(() => buildBranchTimeline(view?.items ?? [], author), [view?.items, author]);
  const { transcript, requests } = useChatTranscript(view, chatId, conversationId);
  const threadLinks = useThreadLinks(workspace.workspace.path);
  const input = useRef<ComposerEditorHandle>(null);
  const tagSource = useComposerTagSource();
  const active = view?.header.activeRuns[0];
  const steerFollowUp = willSteerFollowUp({
    followUp: threadPreferences(state.personalization).followUp,
    nativeSteering: view?.header.conversation.provider.kind === "codex",
    active,
    hasPendingRequests: !!view?.header.pendingRequests.length
  });
  const { sending, error, send, discard, stop } = useChatThreadSend({ client, target, chatId, composer, onComposerChange, onStarted, reload, active });
  const starting = target.kind === "draft" && !!target.draft.threadId;
  const settled = !!thread?.settled;
  const busy = sending || starting;
  const canSend = !busy && !settled && (!!composer.pending || !!composer.text.trim());
  const working = !!active || !!thread?.working || starting;
  return <div className="flex min-h-0 flex-1">
    <div className="flex min-w-0 flex-1 flex-col">
    <TranscriptHistory scrollRef={transcript.ref} onNavigate={transcript.pauseFollowing}>
    <div ref={transcript.ref} onWheel={transcript.onWheel} onScroll={transcript.onScroll} className="min-h-0 flex-1 overflow-y-auto overscroll-contain pl-10 pr-5 pb-6">
      <div className="mx-auto max-w-[760px]">
        {/* The info panel carries this on wider windows. */}
        <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground md:hidden">
          <span className="min-w-0 flex-1 truncate">{thread ? `${thread.branch ? "Branch" : "Task"}${thread.workspaceName ? ` · ${thread.workspaceName}` : ""}` : `New branch with ${bot.name}`}</span>
          {thread && <Button type="button" variant="ghost" size="sm" className="h-7 gap-1 px-2 text-xs" onClick={() => onOpenThread(thread.id)}>
            <SquareArrowOutUpRight className="size-3" aria-hidden="true" />Open thread</Button>}
        </div>
        {target.kind === "draft" && !entries.length && <div className="flex flex-col items-center gap-3 py-10 text-center">
          <SpeakerAvatar botId={bot.botId} avatar={bot.avatar} size={64} />
          <p className="max-w-md text-sm text-muted-foreground">A side chat with {bot.name}. {target.draft.from ? "It knows the chat up to the message you branched from, and nothing said here goes back to the main chat." : "It starts fresh, apart from your main chat."}</p>
          {target.draft.from && <blockquote className="max-w-md truncate border-l-2 pl-3 text-left text-sm text-muted-foreground md:hidden">{target.draft.from.excerpt}</blockquote>}
        </div>}
        {loadError && <div role="alert" className="mt-4"><p>{loadError}</p><Button onClick={reload}>Reload branch</Button></div>}
        {view?.nextBefore && <div className="mt-4 flex justify-center"><Button variant="ghost" size="sm" onClick={() => void older()}>Load earlier messages</Button></div>}
        {conversationId && !view && !loadError && <p className="mt-4 text-muted-foreground">Loading…</p>}
        <ChatTranscript entries={entries} workThreads={NO_THREADS} onOpenThread={onOpenThread} onLinkClick={onLinkClick ?? threadLinks} mentions={mentions}
          onQuickReply={view?.header && !working && !settled && !busy && !composer.pending && !requests.toasts.length && !view.header.pendingRequests.length && !view.header.queuedRuns.length
            ? async (reply) => {
              transcript.jumpToLatest();
              await client.execute({ kind: "submit", commandId: crypto.randomUUID(), conversationId: view.header.conversation.id, runId: crypto.randomUUID(), instruction: reply });
            } : undefined} />
        <ChatRequests {...requests} />
        {working && !requests.toasts.length && <ChatTyping bot={bot} thread={thread} view={view} />}
      </div>
    </div>
    </TranscriptHistory>
    {transcript.newActivity && <Button variant="secondary" size="sm" className="mx-auto mb-3 rounded-full" onClick={transcript.jumpToLatest}>
      <ArrowDown className="size-3.5" aria-hidden="true" />Jump to latest</Button>}
    <div className="mx-auto w-full max-w-[808px] space-y-2 px-4 pb-5 sm:px-6">
      {error && <div role="alert" className="flex flex-wrap items-center justify-between gap-2 text-sm text-destructive">
        <p className="min-w-0 flex-1">{error}</p>
        {hasProviders && (providerSetup?.openProviderSettings || (isNoraChat(bot.botId) && openBotSettings)) && (
          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
            {isNoraChat(bot.botId) && openBotSettings && (
              <Button type="button" size="sm" variant="outline" className="h-7 text-xs text-foreground" onClick={openBotSettings}>Configure Nora</Button>
            )}
            {providerSetup?.openProviderSettings && (
              <Button type="button" size="sm" variant="outline" className="h-7 text-xs text-foreground" onClick={providerSetup.openProviderSettings}>Open Providers</Button>
            )}
          </div>
        )}
      </div>}
      {conversationId && <ConnectorAuthPromptStack conversationId={conversationId} />}
      {view?.header && <NativeQueue conversationId={view.header.conversation.id} runs={view.header.queuedRuns} paused={view.header.conversation.queuePaused} busy={busy}
        priorityRunId={view.header.conversation.priorityRunId ?? null} canForceSteer={Boolean(active || view.header.conversation.queuePaused)}
        execute={async (command) => { await client.execute(command); }} />}
      {!hasProviders
        ? <ProviderSetupPanel setup={providerSetup} visible={visible} translucent={false} />
        : <ChatComposer tagSource={tagSource} inputRef={input} value={composer.text} disabled={busy || !!composer.pending || settled} canSend={canSend}
          placeholder={settled ? "This thread is settled" : `Message ${bot.name} in this ${thread && !thread.branch ? "task" : "branch"}`}
          sendLabel={composer.pending ? "Retry message" : active ? steerFollowUp ? "Steer message" : "Queue message" : "Send message"}
          pending={composer.pending ? { busy, onDiscard: discard } : null} stop={stop}
          onChange={(text) => onComposerChange({ text })} onSubmit={() => { if (canSend) { transcript.jumpToLatest(); void send(); } }} />}
    </div>
    </div>
    <ChatBranchInfoPanel target={target} bot={bot} model={provider ? bindingModelName(provider) : branchModel} chatWorkspaceName={chatWorkspaceName} onOpenThread={onOpenThread} />
  </div>;
}
