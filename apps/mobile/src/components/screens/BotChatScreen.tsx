import { useComposerAttachments } from "@/hooks/useComposerAttachments";
import { useCallback, useEffect, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { router } from "expo-router";
import type { BotChatScreenProps, BotRouteProps } from "@/types/bot.types";
import type { RemoteBot } from "@shared/types/remote-access/runtimeApi.types";
import type { LoadState } from "@shared/types/remote-access/client/loadState.types";
import type { ConnectedRuntime } from "@/types/connectedRuntime.types";
import type { Theme } from "@/types/theme.types";
import { layout, spacing, type } from "@/theme/tokens";
import { routes } from "@/navigation/routes";
import { botScopeFromParam, findBot } from "@/state/botChats";
import { speakerTint } from "@/state/botAppearance";
import { haptics } from "@/platform/haptics";
import { useTheme } from "@/hooks/useTheme";
import { capabilityGate } from "@shared/remote-access/client/runtimeCompatibility";
import { useBots } from "@/hooks/useBots";
import { useCommandRunner } from "@/hooks/useCommandRunner";
import { useRuntimeSession } from "@/hooks/useRuntimeSession";
import { useStartBotChat } from "@/hooks/useStartBotChat";
import { draftKeys } from "@/drafts/draftStore";
import { useChatBarOverlap } from "@/hooks/useChatBarOverlap";
import { useDraft } from "@/hooks/useDraft";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { LoadFailure } from "@/components/runtimes/LoadFailure";
import { Banner } from "@/components/common/Banner";
import { SpeakerAvatar } from "@/components/common/SpeakerAvatar";
import { GlassButton } from "@/components/common/GlassButton";
import { Inset } from "@/components/common/Inset";
import { UnsentConversationRow } from "@/components/conversations/UnsentConversationRow";
import { Composer } from "@/components/chat/Composer";
import { DockedArea } from "@/components/chat/DockedArea";
import type { OutgoingMessage } from "@/types/composer.types";
import { ChatTitle } from "@/components/shell/ChatTitle";
import { ConversationShell } from "@/components/shell/ConversationShell";

const starters = ["What can you help me with?", "What have you been working on?", "Help me plan my day"];

/** Where a bot's chat begins: its face, name and role with a few openers; the first message creates the chat and opens it. */
export function BotChatScreen({ runtimeId, botId, workspaceId, onOpenChat, inTab }: BotChatScreenProps) {
  const replace = useCallback((conversationId: string) => router.replace(routes.conversation(runtimeId, conversationId)), [runtimeId]);
  const lookup = useRuntimeSession(runtimeId);
  const bots = useBots(lookup.status === "ready" ? lookup.session : null);
  const bot = bots.state.status === "ready" ? findBot(bots.state.value, botId, botScopeFromParam(workspaceId)) : null;
  return (
    <ConversationShell runtimeId={runtimeId} activeConversationId={null} inTab={inTab}
      center={bot ? <ChatTitle title={bot.name} status={null} bot={{ ...bot, botId: bot.id }} onOpenProfile={() => router.push(routes.botProfile(runtimeId, bot.id, bot.scope))} /> : null}>
      {lookup.status === "ready" ? (
        <BotChatForm bot={bot} botsState={bots.state} key={`${runtimeId}/${botId}/${workspaceId ?? "global"}`} runtime={{ session: lookup.session, snapshot: lookup.snapshot, name: lookup.name }} runtimeId={runtimeId} botId={botId} workspaceId={workspaceId} onOpenChat={onOpenChat ?? replace} />
      ) : null}
    </ConversationShell>
  );
}

function BotChatForm({ bot, botsState, runtime, runtimeId, botId, workspaceId, onOpenChat }: BotRouteProps & { onOpenChat: (conversationId: string) => void; runtime: ConnectedRuntime; bot: RemoteBot | null; botsState: LoadState<RemoteBot[]> }) {
  const styles = useThemedStyles(createStyles);
  const { scheme } = useTheme();
  const overlap = useChatBarOverlap(runtime);
  const [dockHeight, setDockHeight] = useState(0);
  const runner = useCommandRunner(runtime.session);
  const { start, retry, unsent, error } = useStartBotChat(runner, runtimeId, onOpenChat);
  const [instruction, setInstruction] = useDraft(draftKeys.bot(runtimeId, botId, workspaceId));
  const info = runtime.snapshot.info.status === "ready" ? runtime.snapshot.info.value : null;
  const gate = capabilityGate(info, "bots.chat");
  const sendGate = capabilityGate(info, "messages.send");
  const attachments = useComposerAttachments(runtime.session.client, capabilityGate(info, "messages.attachments"));
  const existingChat = bot?.chatConversationId ?? null;

  // A chat that already exists (opened from a stale link, or created from the computer) opens instead of starting a second one.
  useEffect(() => {
    if (existingChat && unsent.length === 0) onOpenChat(existingChat);
  }, [existingChat, onOpenChat, unsent.length]);

  const disabledReason = !gate.enabled || !sendGate.enabled ? gate.reason ?? sendGate.reason
    : botsState.status === "loading" ? "Loading bots…"
    : !bot ? "This bot isn't available on this computer." : null;

  const submit = async (message: OutgoingMessage): Promise<void> => {
    if (disabledReason || !bot) return;
    await start({ bot, message });
  };
  return (
    <DockedArea onDockHeight={setDockHeight} dock={
      <Composer attachments={attachments} draft={instruction} onDraftChange={setInstruction} onSend={submit} disabledReason={disabledReason} placeholder={bot ? `Message ${bot.name}` : "Message"} />
    }>
      <ScrollView style={{ marginTop: -overlap }} contentContainerStyle={[styles.content, { paddingTop: overlap, paddingBottom: dockHeight + spacing.md }]} scrollIndicatorInsets={{ top: overlap, bottom: dockHeight }} keyboardShouldPersistTaps="handled">
        <View style={styles.hero}>
          {bot ? <View style={[styles.stage, { backgroundColor: speakerTint(bot.id, bot.avatar, scheme) }]}><SpeakerAvatar botId={bot.id} avatar={bot.avatar} name={bot.name} size={120} /></View> : null}
          <Text style={styles.heading} accessibilityRole="header">{bot?.name ?? (botsState.status === "loading" ? "" : "Bot")}</Text>
          {bot?.role ? <Text style={styles.role}>{bot.role}</Text> : null}
        </View>
        {bot && !disabledReason ? (
          <View style={styles.starters}>
            {starters.map((text) => (
              <GlassButton key={text} label={text} hint="Puts this in the message field" onPress={() => { haptics.select(); setInstruction(text); }} style={styles.starter}>
                <Text style={styles.starterText}>{text}</Text>
              </GlassButton>
            ))}
          </View>
        ) : null}
        <View style={styles.notices}>
          {botsState.status === "error" ? <LoadFailure snapshot={runtime.snapshot} title="Couldn't load bots" message={botsState.message} /> : null}
          {error ? <Inset><Banner tone="danger" title="Chat hasn't started" message={error} /></Inset> : null}
          {unsent.map((command) => <UnsentConversationRow key={command.key} command={command} sending={runner.inFlight.has(command.key)}
            onRetry={() => void retry(command)} onDiscard={() => void runner.discard(command.key)} />)}
        </View>
      </ScrollView>
    </DockedArea>
  );
}

const createStyles = (theme: Theme) => ({
  content: { flexGrow: 1, width: "100%" as const, maxWidth: layout.chatColumnWidth, alignSelf: "center" as const },
  hero: { flexGrow: 1, alignItems: "center" as const, justifyContent: "center" as const, gap: spacing.sm, paddingHorizontal: spacing.xxl, paddingBottom: spacing.xxl },
  stage: { width: 176, height: 176, borderRadius: 88, alignItems: "center" as const, justifyContent: "center" as const, marginBottom: spacing.sm },
  starters: { flexDirection: "row" as const, flexWrap: "wrap" as const, justifyContent: "center" as const, gap: spacing.sm, paddingHorizontal: layout.gutter, paddingBottom: spacing.md },
  starter: { minHeight: 40, paddingHorizontal: spacing.lg },
  starterText: { ...type.subheadline, color: theme.colors.text },
  heading: { ...type.display, color: theme.colors.text, textAlign: "center" as const },
  role: { ...type.subheadline, color: theme.colors.textMuted, textAlign: "center" as const },
  notices: { gap: spacing.sm }
});
