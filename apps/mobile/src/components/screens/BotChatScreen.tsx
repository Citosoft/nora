import { useComposerAttachments } from "@/hooks/useComposerAttachments";
import { Button } from "@/components/common/Button";
import { useEffect, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { router } from "expo-router";
import type { RemoteBot } from "@shared/types/remote-access/runtimeApi.types";
import type { ConnectedRuntime } from "@/types/runtimeSession.types";
import type { Theme } from "@/types/theme.types";
import { layout, spacing, type } from "@/theme/tokens";
import { routes } from "@/navigation/routes";
import { botScopeFromParam, findBot } from "@/state/botChats";
import { capabilityGate } from "@/state/runtimeCompatibility";
import { useBots } from "@/hooks/useBots";
import { useCommandRunner } from "@/hooks/useCommandRunner";
import { useRuntimeSession } from "@/hooks/useRuntimeSession";
import { useStartBotChat } from "@/hooks/useStartBotChat";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { Banner } from "@/components/common/Banner";
import { KeyboardAvoidingArea } from "@/components/common/KeyboardAvoidingArea";
import { BotAvatar } from "@/components/common/BotAvatar";
import { Inset } from "@/components/common/Inset";
import { UnsentConversationRow } from "@/components/conversations/UnsentConversationRow";
import { Composer } from "@/components/chat/Composer";
import type { OutgoingMessage } from "@/types/composer.types";
import { ComputerPill } from "@/components/shell/ComputerPill";
import { ConversationShell } from "@/components/shell/ConversationShell";

interface BotChatScreenProps {
  runtimeId: string;
  botId: string;
  /** Set for a workspace bot, which has one chat per workspace; null for a global bot. */
  workspaceId: string | null;
}

/** Where a bot's chat begins: the bot's name and role over the composer; the first message creates the chat and opens it. */
export function BotChatScreen({ runtimeId, botId, workspaceId }: BotChatScreenProps) {
  const lookup = useRuntimeSession(runtimeId);
  return (
    <ConversationShell runtimeId={runtimeId} activeConversationId={null} center={<ComputerPill runtimeId={runtimeId} />}>
      {lookup.status === "ready" ? (
        <BotChatForm key={`${runtimeId}/${botId}/${workspaceId ?? "global"}`} runtime={{ session: lookup.session, snapshot: lookup.snapshot, name: lookup.name }} runtimeId={runtimeId} botId={botId} workspaceId={workspaceId} />
      ) : null}
    </ConversationShell>
  );
}

function BotChatForm({ runtime, runtimeId, botId, workspaceId }: BotChatScreenProps & { runtime: ConnectedRuntime }) {
  const styles = useThemedStyles(createStyles);
  const bots = useBots(runtime.session);
  const runner = useCommandRunner(runtime.session);
  const { start, retry, unsent, error } = useStartBotChat(runner, runtimeId);
  const [instruction, setInstruction] = useState("");
  const info = runtime.snapshot.info.status === "ready" ? runtime.snapshot.info.value : null;
  const gate = capabilityGate(info, "bots.chat");
  const canEdit = capabilityGate(info, "bots.manage").enabled;
  const sendGate = capabilityGate(info, "messages.send");
  const attachments = useComposerAttachments(runtime.session.client, capabilityGate(info, "messages.attachments"));
  const list = bots.state.status === "ready" ? bots.state.value : [];
  const bot: RemoteBot | null = findBot(list, botId, botScopeFromParam(workspaceId));
  const existingChat = bot?.chatConversationId ?? null;

  // A chat that already exists (opened from a stale link, or created from the computer) opens instead of starting a second one.
  useEffect(() => {
    if (existingChat && unsent.length === 0) router.replace(routes.conversation(runtimeId, existingChat));
  }, [existingChat, runtimeId, unsent.length]);

  const disabledReason = !gate.enabled || !sendGate.enabled ? gate.reason ?? sendGate.reason
    : bots.state.status === "loading" ? "Loading bots…"
    : !bot ? "This bot isn't available on this computer." : null;

  const submit = async (message: OutgoingMessage): Promise<void> => {
    if (disabledReason || !bot) return;
    await start({ bot, message });
  };
  return (
    <KeyboardAvoidingArea>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.hero}>
          {bot ? <BotAvatar avatar={bot.avatar} name={bot.name} size={72} /> : null}
          <Text style={styles.heading} accessibilityRole="header">{bot?.name ?? "Bot"}</Text>
          {bot?.role ? <Text style={styles.role}>{bot.role}</Text> : null}
          {bot && canEdit ? <Button label="Edit bot" compact variant="ghost" onPress={() => router.push(routes.editBot(runtimeId, bot.id, bot.scope))} /> : null}
        </View>
        <View style={styles.notices}>
          {bots.state.status === "error" ? <Inset><Banner tone="danger" title="Couldn't load bots" message={bots.state.message} /></Inset> : null}
          {error ? <Inset><Banner tone="danger" title="Chat hasn't started" message={error} /></Inset> : null}
          {unsent.map((command) => <UnsentConversationRow key={command.key} command={command} sending={runner.inFlight.has(command.key)}
            onRetry={() => void retry(command)} onDiscard={() => void runner.discard(command.key)} />)}
        </View>
      </ScrollView>
      <Composer attachments={attachments} draft={instruction} onDraftChange={setInstruction} onSend={submit} disabledReason={disabledReason} placeholder={bot ? `Message ${bot.name}` : "Message"} />
    </KeyboardAvoidingArea>
  );
}

const createStyles = (theme: Theme) => ({
  content: { flexGrow: 1, width: "100%" as const, maxWidth: layout.chatColumnWidth, alignSelf: "center" as const, paddingBottom: spacing.md },
  hero: { flexGrow: 1, alignItems: "center" as const, justifyContent: "center" as const, gap: spacing.sm, paddingHorizontal: spacing.xxl, paddingBottom: spacing.xxl },
  heading: { ...type.display, color: theme.colors.text, textAlign: "center" as const },
  role: { ...type.subheadline, color: theme.colors.textMuted, textAlign: "center" as const },
  notices: { gap: spacing.sm }
});
