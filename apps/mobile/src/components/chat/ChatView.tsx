import { useComposerAttachments } from "@/hooks/useComposerAttachments";
import { useEffect, useMemo, useState } from "react";
import { FlatList, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { ConversationView } from "@shared/types/conversation/conversationView.types";
import type { SendMessageRequest } from "@shared/types/remote-access/runtimeApi.types";
import type { ComposerStop } from "@/types/composer.types";
import type { ConversationHandle } from "@/types/conversationHook.types";
import type { CommandRunner } from "@/types/pendingCommand.types";
import type { ConnectedRuntime } from "@/types/connectedRuntime.types";
import type { Theme } from "@/types/theme.types";
import { layout, spacing, type } from "@/theme/tokens";
import { deliveredSends, latestFailure, pendingSendsFor } from "@/state/chatState";
import { capabilityGate } from "@shared/remote-access/client/runtimeCompatibility";
import { buildTimelineEntries, closingMessageIds, timelineEntryKey } from "@/state/timelineEntries";
import { speakerBubble } from "@/state/botAppearance";
import { conversationTurnStatus } from "@/state/turnStatus";
import { withTimeDividers } from "@/state/timeDividers";
import { ConnectorsProvider } from "@/context/connectorsContext";
import { useTheme } from "@/hooks/useTheme";
import { draftKeys } from "@/drafts/draftStore";
import { useChatBarOverlap } from "@/hooks/useChatBarOverlap";
import { useChatScroll } from "@/hooks/useChatScroll";
import { useDraft } from "@/hooks/useDraft";
import { useProviderPicker } from "@/hooks/useProviderPicker";
import { sameProviderBinding } from "@shared/conversations/providerBinding";
import { ProviderPicker } from "./ProviderPicker";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { RequestDock } from "@/components/approvals/RequestDock";
import { ConnectorPromptDock } from "@/components/connectors/ConnectorPromptDock";
import { Banner } from "@/components/common/Banner";
import { Button } from "@/components/common/Button";
import { BackgroundTasksStatus } from "./BackgroundTasksStatus";
import { ChatTurnStatus } from "./ChatTurnStatus";
import { TurnStatus } from "./TurnStatus";
import { Composer } from "./Composer";
import { DockedArea } from "./DockedArea";
import { JumpToLatest } from "./JumpToLatest";
import { PendingSendRow } from "./PendingSendRow";
import { TimelineEntryView } from "./TimelineEntryView";
import type { OutgoingMessage } from "@/types/composer.types";

interface ChatViewProps {
  runtime: ConnectedRuntime;
  runtimeId: string;
  conversation: ConversationHandle;
  view: ConversationView;
  runner: CommandRunner;
  onSend: (message: OutgoingMessage, providerChange?: SendMessageRequest["providerChange"]) => Promise<void>;
  stop: ComposerStop | null;
  /** A notice sits between the top bar and the messages. */
  noticeShown: boolean;
}

export function ChatView({ runtime, runtimeId, conversation, view, runner, onSend, stop, noticeShown }: ChatViewProps) {
  const styles = useThemedStyles(createStyles);
  const insets = useSafeAreaInsets();
  const overlap = useChatBarOverlap(runtime, noticeShown);
  const conversationId = view.header.conversation.id;
  const [draft, setDraft] = useDraft(draftKeys.chat(runtimeId, conversationId));
  const [dockHeight, setDockHeight] = useState(0);
  const [foldedRequestId, setFoldedRequestId] = useState<string | null>(null);
  const info = runtime.snapshot.info.status === "ready" ? runtime.snapshot.info.value : null;
  const sendGate = capabilityGate(info, "messages.send");
  const attachments = useComposerAttachments(runtime.session.client, capabilityGate(info, "messages.attachments"));
  const decideGate = capabilityGate(info, "actions.decide");
  const thread = view.header.conversation;
  const pickerEnabled = capabilityGate(info, "providers.configure").enabled && !thread.direct && !thread.group;
  const picker = useProviderPicker(runtime.session, thread.workspace.projectId, pickerEnabled, thread.provider);
  const reachable = runtime.snapshot.info.status !== "error";
  const bot = thread.direct;
  const { scheme } = useTheme();
  const bubble = useMemo(() => bot ? speakerBubble(bot.botId, bot.avatar, scheme) : null, [bot, scheme]);
  const isBotChat = Boolean(bot);
  const isChat = isBotChat || Boolean(thread.group);
  const entries = useMemo(() => {
    const built = buildTimelineEntries(view.items, isChat);
    return isBotChat ? withTimeDividers(built) : built;
  }, [isBotChat, isChat, view.items]);
  const sends = pendingSendsFor(runner.pending, conversationId);
  const failure = latestFailure(view);
  const requests = view.header.pendingRequests;
  // An answered request stays listed until the agent takes the answer; the next one can be asked meanwhile.
  const waiting = requests.filter((request) => request.status !== "responding");
  const request = waiting[0] ?? requests[0];
  const folded = request?.id === foldedRequestId;
  const activeRuns = view.header.activeRuns;
  const closing = useMemo(() => closingMessageIds(view.items, new Set(activeRuns.map(({ id }) => id))), [activeRuns, view.items]);
  const { olderHistory, loadOlder } = conversation;
  const scroll = useChatScroll(view.nextBefore === null || olderHistory.loading || olderHistory.error ? null : loadOlder);
  const { olderSettled } = scroll;
  useEffect(() => {
    if (olderHistory.loading) return undefined;
    // Rows from the new page are measured over the next frames; until then their height still counts as added above.
    const timer = setTimeout(olderSettled, 300);
    return () => clearTimeout(timer);
  }, [olderHistory.loading, olderSettled]);

  useEffect(() => {
    for (const delivered of deliveredSends(view, sends)) void runner.discard(delivered.key);
  }, [runner, sends, view]);

  const send = async (message: OutgoingMessage): Promise<void> => {
    scroll.toLatest(false);
    const next = picker.value;
    const providerChange = pickerEnabled && next && !sameProviderBinding(thread.provider, next) ? { expected: thread.provider, next } : undefined;
    const pendingSend = onSend(message, providerChange);
    // Show the user's own message (pending row or echoed item) even if content-size events were coalesced.
    setTimeout(() => scroll.toLatest(true), 50);
    await pendingSend;
  };

  return (
    <ConnectorsProvider runtime={runtime} working={activeRuns.length > 0}>
      <DockedArea onDockHeight={setDockHeight} dock={<>
        {request ? <RequestDock runtimeId={runtimeId} conversationId={conversationId} request={request} count={waiting.length} runner={runner} gate={decideGate}
          folded={folded} onToggle={() => setFoldedRequestId(folded ? null : request.id)} /> : <ConnectorPromptDock conversationId={conversationId} />}
        {/* A question takes the message field's place, so there is one obvious thing to answer; folding it brings the field and Stop back. */}
        {request?.kind === "question" && !folded ? <View style={{ height: insets.bottom }} /> : (
          <Composer attachments={attachments} draft={draft} onDraftChange={setDraft} onSend={send} stop={stop} placeholder={bot ? `Message ${bot.name}` : "Reply to Nora"}
            disabledReason={!reachable ? "Your computer is offline" : thread.archivedAt ? "Unarchive this chat to reply" : !sendGate.enabled ? sendGate.reason : picker.problem}
            context={pickerEnabled ? <ProviderPicker providers={picker.providers} value={picker.value} onChange={picker.onChange} disabled={Boolean(stop)}
              problem={picker.problem} onRefresh={picker.refresh}
              usage={capabilityGate(info, "providers.usage").enabled ? { session: runtime.session, runtimeId } : undefined} /> : undefined} />
        )}
      </>}>
        <View style={[styles.timeline, { marginTop: -overlap }]}>
          <FlatList ref={scroll.list} data={entries} keyExtractor={timelineEntryKey} renderItem={({ item }) => <TimelineEntryView entry={item} bubble={bubble} closing={item.kind === "item" && closing.has(item.item.id)} />}
            contentContainerStyle={[styles.content, { paddingTop: overlap + spacing.md }]} scrollIndicatorInsets={{ top: overlap, bottom: dockHeight }} {...scroll.listProps}
            accessibilityLabel="Conversation" keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive"
            ListHeaderComponent={view.nextBefore !== null ? (
              <View style={styles.older}>
                <Button label="Load earlier messages" variant="ghost" compact busy={olderHistory.loading} onPress={loadOlder} />
                {olderHistory.error ? <Text style={styles.muted}>{olderHistory.error}</Text> : null}
              </View>
            ) : entries.length === 0 ? <Text style={styles.muted}>No messages yet.</Text> : undefined}
            ListFooterComponent={
              // Space for the dock goes here, not in the list's padding: browsers don't report a padding change as a new content size.
              <View style={[styles.footer, { paddingBottom: dockHeight }]}>
                {failure?.failure ? <Banner tone="danger" title="The last task failed" message={failure.failure.message} /> : null}
                {sends.map((command) => (
                  <PendingSendRow key={command.key} colors={bubble} command={command} sending={runner.inFlight.has(command.key)}
                    onRetry={() => void runner.retry(command.key)}
                    onDiscard={() => {
                      if (!draft) setDraft(command.instruction);
                      void runner.discard(command.key);
                    }} />
                ))}
                {isChat ? <ChatTurnStatus runtime={runtime} view={view} /> : <TurnStatus view={view} status={conversationTurnStatus(view)} />}
                <BackgroundTasksStatus tasks={view.header.backgroundTasks} />
              </View>
            } />
          <JumpToLatest visible={scroll.away} above={dockHeight} onPress={() => scroll.toLatest(true)} />
        </View>
      </DockedArea>
    </ConnectorsProvider>
  );
}

const createStyles = (theme: Theme) => ({
  timeline: { flex: 1, minHeight: 0 },
  content: { width: "100%" as const, maxWidth: layout.chatColumnWidth, alignSelf: "center" as const, paddingHorizontal: layout.gutter + 2, paddingBottom: spacing.lg, gap: spacing.lg },
  older: { alignItems: "center" as const, gap: spacing.xs },
  footer: { gap: spacing.md },
  muted: { ...type.footnote, color: theme.colors.textMuted, textAlign: "center" as const }
});
