import { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { router, type Href } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { SidebarProps } from "@/types/sidebar.types";
import type { Theme } from "@/types/theme.types";
import { layout, spacing, type } from "@/theme/tokens";
import { routes } from "@/navigation/routes";
import { waitingRequestCount } from "@/state/chatSections";
import { useConversationList } from "@/hooks/useConversationList";
import { useRuntimeSession } from "@/hooks/useRuntimeSession";
import { useTheme } from "@/hooks/useTheme";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { BarIconButton } from "@/components/common/BarIconButton";
import { SearchField } from "@/components/common/SearchField";
import { SidebarGlyph } from "@/components/common/SidebarGlyph";
import { ThreadList } from "@/components/conversations/ThreadList";
import { NoraMark } from "@/components/common/NoraMark";
import { SidebarBots } from "./SidebarBots";
import { SidebarFooter } from "./SidebarFooter";
import { SidebarRow } from "./SidebarRow";

/** Search, the dashboard, New chat, Inbox and bots, then chats grouped by what needs you and when; the account row leads to everything else. */
export function SidebarContent({ runtimeId, runtimeName, activeConversationId, onCollapse }: SidebarProps) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const lookup = useRuntimeSession(runtimeId);
  const { state } = useConversationList(lookup.status === "ready" ? lookup.session : null);
  const [search, setSearch] = useState("");
  const [projectId, setProjectId] = useState<string | null>(null);
  const summaries = state.status === "ready" ? state.value : state.status === "error" ? state.stale ?? [] : [];
  const waiting = waitingRequestCount(summaries);

  const go = (href: Href, mode: "push" | "replace" = "push"): void => {
    if (mode === "replace") router.replace(href);
    else router.push(href);
  };
  const openChat = (conversationId: string): void => go(routes.conversation(runtimeId, conversationId), "replace");

  return (
    <View style={[styles.fill, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <View style={styles.brand}>
          <NoraMark size={28} />
          <Text style={styles.brandText} numberOfLines={1}>Nora</Text>
        </View>
        <BarIconButton label="Collapse sidebar" onPress={onCollapse}><SidebarGlyph color={colors.text} /></BarIconButton>
      </View>
      <View style={styles.search}><SearchField value={search} onChange={setSearch} placeholder="Search chats" /></View>
      <ScrollView style={styles.fill} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        {search.trim() ? null : (
          <>
            <View>
              <SidebarRow label="Dashboard" icon="grid-outline" onPress={() => go(routes.dashboard)} />
              <SidebarRow label="New chat" icon="create-outline" selected={activeConversationId === null} onPress={() => go(routes.newConversation(runtimeId, projectId), "replace")} />
              <SidebarRow label="Inbox" icon="file-tray-outline" detail={waiting ? String(waiting) : null}
                accessibilityLabel={waiting ? `Inbox, ${waiting} waiting for you` : "Inbox"} onPress={() => go(routes.inbox(runtimeId))} />
            </View>
            <SidebarBots runtimeId={runtimeId} projectId={projectId} activeConversationId={activeConversationId} summaries={summaries} onNavigate={go} />
          </>
        )}
        <ThreadList runtimeId={runtimeId} state={state} search={search} activeConversationId={activeConversationId} projectId={projectId} onProject={setProjectId} onOpen={openChat} />
      </ScrollView>
      <SidebarFooter runtimeId={runtimeId} runtimeName={runtimeName} onOpenSettings={() => go(routes.settings)} />
    </View>
  );
}

const createStyles = (theme: Theme) => ({
  fill: { flex: 1 },
  header: { height: layout.chatBarHeight, flexDirection: "row" as const, alignItems: "center" as const, paddingLeft: spacing.xl, paddingRight: spacing.sm },
  brand: { flex: 1, flexDirection: "row" as const, alignItems: "center" as const, gap: spacing.sm },
  brandText: { ...type.title3, color: theme.colors.text, flexShrink: 1 },
  search: { paddingHorizontal: spacing.md, paddingBottom: spacing.sm },
  content: { paddingHorizontal: spacing.sm + 2, paddingBottom: spacing.xl, gap: spacing.md }
});
