import { useMemo, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { router, type Href } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { ConversationSummary } from "@shared/types/conversation/queries.types";
import type { ChatActionTarget } from "@/types/chatActions.types";
import type { SidebarProps } from "@/types/sidebar.types";
import type { Theme } from "@/types/theme.types";
import { layout, spacing, type } from "@/theme/tokens";
import { pixelGlyphs } from "@/visuals/pixelGlyphs";
import { haptics } from "@/platform/haptics";
import { routes } from "@/navigation/routes";
import { chatSections, isUnfinished, waitingRequestCount } from "@/state/chatSections";
import { filterByProject } from "@/state/conversationSearch";
import { capabilityGate } from "@shared/remote-access/client/runtimeCompatibility";
import { useConversationList } from "@/hooks/useConversationList";
import { useNow } from "@/hooks/useNow";
import { useProjects } from "@/hooks/useProjects";
import { useRuntimeSession } from "@/hooks/useRuntimeSession";
import { useTheme } from "@/hooks/useTheme";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { BarIconButton } from "@/components/common/BarIconButton";
import { SearchField } from "@/components/common/SearchField";
import { SidebarGlyph } from "@/components/common/SidebarGlyph";
import { ChatActions } from "@/components/conversations/ChatActions";
import { PixelGlyph } from "@/components/visuals/PixelGlyph";
import { SidebarBots } from "./SidebarBots";
import { SidebarChatRow } from "./SidebarChatRow";
import { SidebarFooter } from "./SidebarFooter";
import { SidebarHeading, SidebarNote } from "./SidebarHeading";
import { SidebarRow } from "./SidebarRow";
import { SidebarSearchResults } from "./SidebarSearchResults";
import { WorkspaceFilter } from "./WorkspaceFilter";

/** Search, the dashboard, New chat, Inbox and bots, then chats grouped by what needs you and when; the account row leads to everything else. */
export function SidebarContent({ runtimeId, runtimeName, activeConversationId, persistent = false, onClose }: SidebarProps) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const now = useNow();
  const lookup = useRuntimeSession(runtimeId);
  const session = lookup.status === "ready" ? lookup.session : null;
  const info = lookup.status === "ready" && lookup.snapshot.info.status === "ready" ? lookup.snapshot.info.value : null;
  const projects = useProjects(session);
  const { state } = useConversationList(session);
  const [search, setSearch] = useState("");
  const [projectId, setProjectId] = useState<string | null>(null);
  const [target, setTarget] = useState<ChatActionTarget | null>(null);
  const summaries = useMemo(() => (state.status === "ready" ? state.value : state.status === "error" ? state.stale ?? [] : []), [state]);
  // A bot's direct chat lives under Bots rather than among the chats.
  const chats = useMemo(() => summaries.filter(({ conversation }) => !conversation.direct), [summaries]);
  const sections = useMemo(() => chatSections(filterByProject(chats, projectId), now), [chats, now, projectId]);
  const projectList = projects.state.status === "ready" ? projects.state.value : [];
  const waiting = waitingRequestCount(summaries);

  const go = (href: Href, mode: "push" | "replace" = "push"): void => {
    // The drawer covers the chat so it gets out of the way; the permanent column stays as it is.
    if (!persistent) onClose();
    if (mode === "replace") router.replace(href);
    else router.push(href);
  };
  const openChat = (conversationId: string): void => go(routes.conversation(runtimeId, conversationId), "replace");
  const openActions = capabilityGate(info, "conversations.update").enabled ? (summary: ConversationSummary): void => {
    haptics.select();
    setTarget({ conversation: summary.conversation, busy: isUnfinished(summary) });
  } : undefined;

  return (
    <View style={[styles.fill, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <View style={styles.brand}>
          <PixelGlyph bitmap={pixelGlyphs.mark} cell={3.5} />
          <Text style={styles.brandText} numberOfLines={1}>Nora</Text>
        </View>
        <BarIconButton label={persistent ? "Collapse sidebar" : "Close sidebar"} onPress={onClose}><SidebarGlyph color={colors.text} /></BarIconButton>
      </View>
      <View style={styles.search}><SearchField value={search} onChange={setSearch} placeholder="Search chats" /></View>
      <ScrollView style={styles.fill} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        {search.trim() ? <SidebarSearchResults session={session} open={chats} search={search} activeConversationId={activeConversationId} onOpen={openChat} onLongPress={openActions} /> : (
          <>
            <View>
              <SidebarRow label="Dashboard" icon="grid-outline" onPress={() => go(routes.dashboard)} />
              <SidebarRow label="New chat" icon="create-outline" selected={activeConversationId === null} onPress={() => go(routes.newConversation(runtimeId, projectId), "replace")} />
              <SidebarRow label="Inbox" icon="file-tray-outline" detail={waiting ? String(waiting) : null}
                accessibilityLabel={waiting ? `Inbox, ${waiting} waiting for you` : "Inbox"} onPress={() => go(routes.inbox(runtimeId))} />
            </View>
            <SidebarBots runtimeId={runtimeId} projectId={projectId} activeConversationId={activeConversationId} summaries={summaries} persistent={persistent} onNavigate={go} />
            <View style={styles.chats}>
              {projectList.length > 1 ? <SidebarHeading title="Chats" action={<WorkspaceFilter workspaces={projectList} selectedId={projectId} onSelect={setProjectId} />} /> : null}
              {state.status === "loading" ? <SidebarNote text="Loading…" /> : null}
              {state.status === "error" ? <SidebarNote text={state.message} /> : null}
              {state.status !== "loading" && !sections.length ? <SidebarNote text="No chats yet." /> : null}
              {sections.map((section) => (
                <View key={section.id}>
                  <SidebarHeading title={section.title} />
                  {section.items.map((item) => <SidebarChatRow key={item.conversation.id} summary={item} selected={item.conversation.id === activeConversationId} onOpen={openChat} onLongPress={openActions} />)}
                </View>
              ))}
            </View>
          </>
        )}
      </ScrollView>
      <SidebarFooter runtimeId={runtimeId} runtimeName={runtimeName} onOpenSettings={() => go(routes.settings)} />
      {session ? <ChatActions session={session} target={target} onClose={() => setTarget(null)} /> : null}
    </View>
  );
}

const createStyles = (theme: Theme) => ({
  fill: { flex: 1 },
  header: { height: layout.navBarHeight + spacing.xs, flexDirection: "row" as const, alignItems: "center" as const, paddingLeft: spacing.xl, paddingRight: spacing.sm },
  brand: { flex: 1, flexDirection: "row" as const, alignItems: "center" as const, gap: spacing.sm },
  brandText: { ...type.title3, color: theme.colors.text, flexShrink: 1 },
  search: { paddingHorizontal: spacing.md, paddingBottom: spacing.sm },
  content: { paddingHorizontal: spacing.sm + 2, paddingBottom: spacing.xl, gap: spacing.md },
  chats: { gap: spacing.sm }
});
