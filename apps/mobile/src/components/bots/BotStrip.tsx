import { Pressable, ScrollView, Text, View } from "react-native";
import type { BotStripProps, BotTileProps } from "@/types/bot.types";
import type { Theme } from "@/types/theme.types";
import { radii, spacing, type } from "@/theme/tokens";
import { haptics } from "@/platform/haptics";
import { useTheme } from "@/hooks/useTheme";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { SpeakerAvatar } from "@/components/common/SpeakerAvatar";
import { Icon } from "@/components/common/Icon";
import { StatusDot } from "@/components/common/StatusDot";

const avatarSize = 52;

/** Bots as a swipeable row of faces, for places where they sit above something else. */
export function BotStrip({ cards, onOpen, onCreate, activeConversationId = null, scrollBar = false, background }: BotStripProps) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={scrollBar} contentContainerStyle={styles.strip}>
      {cards.map(({ key, bot, status, face }) => {
        const flagged = status && (status.tone === "active" || status.tone === "attention" || status.tone === "danger") ? status.tone : null;
        return (
          <BotTile key={key} name={bot.name} selected={!!bot.chatConversationId && bot.chatConversationId === activeConversationId}
            accessibilityLabel={[bot.name, bot.role, flagged ? status?.label : null].filter(Boolean).join(", ")} onPress={() => { haptics.select(); onOpen(bot); }}>
            <SpeakerAvatar botId={bot.id} avatar={bot.avatar} name={bot.name} size={avatarSize} state={face} />
            {flagged ? <View style={[styles.badge, { backgroundColor: background }]}><StatusDot tone={flagged} size={10} /></View> : null}
          </BotTile>
        );
      })}
      {onCreate ? (
        <BotTile name="New" accessibilityLabel="Create bot" onPress={onCreate}>
          <View style={styles.create}><Icon name="add" size={24} color={colors.text} /></View>
        </BotTile>
      ) : null}
    </ScrollView>
  );
}

function BotTile({ name, accessibilityLabel, selected = false, onPress, children }: BotTileProps) {
  const styles = useThemedStyles(createStyles);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} accessibilityState={{ selected }} onPress={onPress}
      style={({ pressed }) => [styles.tile, selected && styles.selected, pressed && styles.pressed]}>
      <View>{children}</View>
      <Text style={styles.name} numberOfLines={1}>{name}</Text>
    </Pressable>
  );
}

const createStyles = (theme: Theme) => ({
  strip: { flexGrow: 1, paddingHorizontal: spacing.xs, gap: spacing.xxs },
  tile: { width: 72, alignItems: "center" as const, gap: spacing.xs, paddingVertical: spacing.sm, borderRadius: radii.md },
  selected: { backgroundColor: theme.colors.sidebarSelected },
  pressed: { opacity: 0.55 },
  badge: { position: "absolute" as const, right: 0, bottom: 0, padding: 2, borderRadius: radii.pill },
  create: { width: avatarSize, height: avatarSize, borderRadius: avatarSize / 2, alignItems: "center" as const, justifyContent: "center" as const, backgroundColor: theme.colors.fill },
  name: { ...type.caption, color: theme.colors.text, maxWidth: 66, textAlign: "center" as const }
});
