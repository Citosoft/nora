import { useState } from "react";
import { Text, View } from "react-native";
import { router } from "expo-router";
import { isNoraChat } from "@shared/bots/noraChat";
import type { BotRouteProps } from "@/types/bot.types";
import type { ConnectedRuntime } from "@/types/connectedRuntime.types";
import type { Theme } from "@/types/theme.types";
import { layout, radii, spacing, type } from "@/theme/tokens";
import { speakerTint } from "@/state/botAppearance";
import { botChatHref, botScopeFromParam, findBot } from "@/state/botChats";
import { findEditableBot } from "@/state/botSettings";
import { capabilityGate } from "@shared/remote-access/client/runtimeCompatibility";
import { useBots } from "@/hooks/useBots";
import { useBotSettings } from "@/hooks/useBotSettings";
import { useSaveBotModel } from "@/hooks/useSaveBotModel";
import { useTheme } from "@/hooks/useTheme";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { SpeakerAvatar } from "@/components/common/SpeakerAvatar";
import { Banner } from "@/components/common/Banner";
import { Button } from "@/components/common/Button";
import { Inset } from "@/components/common/Inset";
import { ListRow } from "@/components/common/ListRow";
import { ListSection } from "@/components/common/ListSection";
import { StateView } from "@/components/common/StateView";
import { BotEditorHost } from "./BotEditorHost";
import { BotModelRow } from "./BotModelRow";
import { BotNotificationsRow } from "./BotNotificationsRow";
import { BotRoutines } from "./BotRoutines";

/** Who a bot is: its face, name and role, its routines, what it was told to do and how it works. */
export function BotProfile({ runtime, runtimeId, botId, workspaceId }: BotRouteProps & { runtime: ConnectedRuntime }) {
  const styles = useThemedStyles(createStyles);
  const { scheme } = useTheme();
  const [editing, setEditing] = useState(false);
  const info = runtime.snapshot.info.status === "ready" ? runtime.snapshot.info.value : null;
  const canManage = capabilityGate(info, "bots.manage").enabled && !isNoraChat(botId);
  const canChooseModel = capabilityGate(info, "bots.definitions").enabled;
  const model = useSaveBotModel(runtime.session);
  const scope = botScopeFromParam(workspaceId);
  const { state, refresh } = useBots(runtime.session);
  const settings = useBotSettings(canManage ? runtime.session : null).state;
  if (state.status === "loading") return <StateView kind="loading" message="Loading bot…" />;
  const bots = state.status === "ready" ? state.value : state.stale;
  if (!bots) return <StateView kind="error" title="Couldn’t load this bot" message={state.status === "error" ? state.message : ""} onRetry={refresh} />;
  const bot = findBot(bots, botId, scope);
  if (!bot) return <StateView kind="empty" icon="happy-outline" title="Bot not found" message="It may have been removed on your computer." />;
  const saved = settings.status === "ready" ? settings.value : settings.status === "error" ? settings.stale : null;
  const definition = saved ? findEditableBot(saved.bots, botId, scope) : null;
  const workspace = workspaceId ? saved?.projects.find(({ id }) => id === workspaceId)?.name ?? "One workspace" : "Every workspace";
  return (
    <>
      <View style={styles.header}>
        <View style={[styles.stage, { backgroundColor: speakerTint(bot.id, bot.avatar, scheme) }]}><SpeakerAvatar botId={bot.id} avatar={bot.avatar} name={bot.name} size={96} /></View>
        <View style={styles.names}>
          <Text style={styles.name} accessibilityRole="header">{bot.name}</Text>
          {bot.role ? <Text style={styles.role}>{bot.role}</Text> : null}
        </View>
        <View style={styles.actions}>
          <Button label="Message" variant="primary" icon="chatbubble" compact onPress={() => router.dismissTo(botChatHref(runtimeId, bot))} />
          {canManage ? <Button label="Edit" icon="pencil" compact accessibilityLabel={`Edit ${bot.name}`} onPress={() => setEditing(true)} /> : null}
        </View>
      </View>
      <BotRoutines runtimeId={runtimeId} bot={bot} session={runtime.session} info={info} />
      {definition?.instructions ? (
        <ListSection header="Instructions">
          <Text style={styles.instructions} selectable>{definition.instructions}</Text>
        </ListSection>
      ) : null}
      {model.error ? <Inset><Banner tone="danger" title="Couldn’t change the model" message={model.error} /></Inset> : null}
      <ListSection header="Details" separatorInset={layout.rowIconInset}>
        <ListRow title="Works in" value={workspace} icon="folder-outline" />
        {capabilityGate(info, "bots.notifications").enabled ? <BotNotificationsRow session={runtime.session} botId={botId} /> : null}
        {!definition ? null : canChooseModel ? <BotModelRow session={runtime.session} workspaceId={workspaceId ?? saved?.projects[0]?.id ?? null} binding={definition.binding} busy={model.saving}
          onChange={(binding) => void model.save(definition, binding)} /> : <ListRow title="Model" value={definition.binding.model} icon="hardware-chip-outline" />}
      </ListSection>
      {editing ? <BotEditorHost session={runtime.session} info={info} intent={{ kind: "edit", botId, scope }} onSaved={() => setEditing(false)} onClose={() => setEditing(false)} /> : null}
    </>
  );
}

const createStyles = (theme: Theme) => ({
  header: { alignItems: "center" as const, gap: spacing.lg, paddingHorizontal: layout.gutter },
  stage: { width: 144, height: 144, borderRadius: radii.pill, alignItems: "center" as const, justifyContent: "center" as const },
  names: { alignItems: "center" as const, gap: spacing.xxs },
  name: { ...type.largeTitle, color: theme.colors.text, textAlign: "center" as const },
  role: { ...type.body, color: theme.colors.textMuted, textAlign: "center" as const },
  actions: { flexDirection: "row" as const, gap: spacing.sm },
  instructions: { ...type.callout, color: theme.colors.text, paddingHorizontal: layout.gutter, paddingVertical: spacing.md }
});
