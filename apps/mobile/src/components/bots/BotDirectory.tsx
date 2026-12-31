import { useRef, useState } from "react";
import { RefreshControl, ScrollView, Text, View, type ScrollViewInstance } from "react-native";
import { router } from "expo-router";
import type { RemoteBot } from "@shared/types/remote-access/runtimeApi.types";
import type { BotDirectoryProps } from "@/types/botSettings.types";
import type { Theme } from "@/types/theme.types";
import { layout, spacing, type } from "@/theme/tokens";
import { routes } from "@/navigation/routes";
import { botChatHref } from "@/state/botChats";
import { botDirectoryView, isUnread, unreadBelow } from "@/state/botDirectory";
import { capabilityGate } from "@shared/remote-access/client/runtimeCompatibility";
import { useBotCards } from "@/hooks/useBotCards";
import { useConversationList } from "@/hooks/useConversationList";
import { useIsWideLayout } from "@/hooks/useIsWideLayout";
import { useNow } from "@/hooks/useNow";
import { useProjects } from "@/hooks/useProjects";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { useUnreadThreads } from "@/hooks/useUnreadThreads";
import { Banner } from "@/components/common/Banner";
import { Inset } from "@/components/common/Inset";
import { KeyboardAvoidingArea } from "@/components/common/KeyboardAvoidingArea";
import { StateView } from "@/components/common/StateView";
import { AssistantHero } from "./AssistantHero";
import { BotDirectoryBar } from "./BotDirectoryBar";
import { BotEditorHost } from "./BotEditorHost";
import { BotRow } from "./BotRow";

/** The part of the list the floating bar covers. */
const barHeight = 96;

/** Everyone you can message on a computer, like a messaging app's chat list with Nora above it; the editor opens over it. */
export function BotDirectory({ runtime, runtimeId, intent, onIntent }: BotDirectoryProps) {
  const styles = useThemedStyles(createStyles);
  const now = useNow();
  const wide = useIsWideLayout();
  const [search, setSearch] = useState("");
  const scroll = useRef<ScrollViewInstance>(null);
  const [viewport, setViewport] = useState(0);
  const [offset, setOffset] = useState(0);
  const [listTop, setListTop] = useState(0);
  const info = runtime.snapshot.info.status === "ready" ? runtime.snapshot.info.value : null;
  const chat = capabilityGate(info, "bots.chat");
  const manage = capabilityGate(info, "bots.manage");
  const session = chat.enabled ? runtime.session : null;
  const conversations = useConversationList(session).state;
  const projects = useProjects(session).state;
  const unread = useUnreadThreads(capabilityGate(info, "inbox.read").enabled ? session : null);
  const { state, refresh, cards } = useBotCards(session, conversations.status === "ready" ? conversations.value : []);
  const projectList = projects.status === "ready" ? projects.value : [];
  const { assistant, rows } = botDirectoryView(cards, search);
  const below = viewport ? unreadBelow(rows, unread, layout.botRowHeight, offset + viewport - barHeight - listTop) : [];

  const close = (): void => onIntent({ kind: "list" });
  const open = (bot: RemoteBot): void => router.push(botChatHref(runtimeId, bot));
  const openProfile = (bot: RemoteBot): void => router.push(routes.botProfile(runtimeId, bot.id, bot.scope));
  const workspaceName = ({ scope }: RemoteBot): string | null => scope.kind === "workspace" ? projectList.find(({ id }) => id === scope.workspaceId)?.name ?? null : null;
  const showUnread = (): void => {
    const next = below[0];
    if (next !== undefined) scroll.current?.scrollTo({ y: listTop + next * layout.botRowHeight - (viewport - barHeight) / 2, animated: true });
  };
  if (info && !chat.enabled) return <Inset><Banner tone="neutral" title="Bots" message={chat.reason} /></Inset>;
  return (
    <KeyboardAvoidingArea>
      <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content} scrollEventThrottle={32}
        onLayout={(event) => setViewport(event.nativeEvent.layout.height)} onScroll={(event) => setOffset(event.nativeEvent.contentOffset.y)}
        refreshControl={<RefreshControl refreshing={state.status === "ready" && state.refreshing} onRefresh={refresh} />}>
        {state.status === "loading" ? <StateView kind="loading" message="Loading bots…" /> : null}
        {state.status === "error" ? <StateView kind="error" title="Couldn’t load bots" message={state.message} onRetry={refresh} /> : null}
        {assistant ? <AssistantHero card={assistant} unread={isUnread(assistant, unread)} onOpen={() => open(assistant.bot)} onOpenProfile={() => openProfile(assistant.bot)} /> : null}
        <View onLayout={(event) => setListTop(event.nativeEvent.layout.y)}>
          {rows.map((card) => <BotRow key={card.key} card={card} now={now} unread={isUnread(card, unread)} workspaceName={workspaceName(card.bot)}
            onOpen={() => open(card.bot)} onOpenProfile={() => openProfile(card.bot)} />)}
        </View>
        {state.status === "ready" && !rows.length ? (
          <Text style={styles.empty}>{search.trim() ? `No bots match “${search.trim()}”.` : manage.enabled ? "Tap + to make a bot with its own name, face and instructions." : "No other bots yet."}</Text>
        ) : null}
      </ScrollView>
      <BotDirectoryBar search={search} onSearch={setSearch} unreadBelow={below.length} onShowUnread={showUnread}
        onOpenDashboard={wide ? null : () => router.dismissTo(routes.dashboard)} />
      {intent.kind === "list" ? null : manage.enabled ? (
        <BotEditorHost key={JSON.stringify(intent)} session={runtime.session} intent={intent} onClose={close}
          onSaved={(bot) => router.replace(routes.botChat(runtimeId, bot.id, bot.scope))} />
      ) : info ? <Inset><Banner tone="neutral" title="Bot management" message={manage.reason} /></Inset> : null}
    </KeyboardAvoidingArea>
  );
}

const createStyles = (theme: Theme) => ({
  content: { paddingBottom: barHeight + spacing.lg },
  empty: { ...type.subheadline, color: theme.colors.textMuted, textAlign: "center" as const, paddingHorizontal: layout.gutter * 2, paddingVertical: spacing.xl }
});
