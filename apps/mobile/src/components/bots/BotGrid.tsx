import { Pressable, Text, View } from "react-native";
import type { BotCard, BotGridProps } from "@/types/bot.types";
import type { Theme } from "@/types/theme.types";
import { layout, radii, spacing, type } from "@/theme/tokens";
import { speakerTint } from "@/state/botAppearance";
import { relativeTime, shortTime } from "@/state/relativeTime";
import { haptics } from "@/platform/haptics";
import { useIsWideLayout } from "@/hooks/useIsWideLayout";
import { useNow } from "@/hooks/useNow";
import { useTheme } from "@/hooks/useTheme";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { SpeakerAvatar } from "@/components/common/SpeakerAvatar";
import { Icon } from "@/components/common/Icon";

/** Bots as cards in their own colours, each with its face and what was last said. */
export function BotGrid({ cards, onOpen, onCreate }: BotGridProps) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const cell = { width: useIsWideLayout() ? "25%" as const : "50%" as const };
  const now = useNow();
  return (
    <View style={styles.grid}>
      {cards.map((card) => <View key={card.key} style={[styles.cell, cell]}><Card card={card} now={now} onPress={() => { haptics.select(); onOpen(card.bot); }} /></View>)}
      {onCreate ? (
        <View style={[styles.cell, cell]}>
          <Pressable accessibilityRole="button" accessibilityLabel="Create bot" onPress={onCreate} style={({ pressed }) => [styles.card, styles.create, pressed && styles.pressed]}>
            <Icon name="add" size={30} color={colors.textMuted} />
            <Text style={styles.createText}>New bot</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

function Card({ card, now, onPress }: { card: BotCard; now: Date; onPress: () => void }) {
  const styles = useThemedStyles(createStyles);
  const { colors, scheme } = useTheme();
  const { bot, status } = card;
  const time = card.at ? relativeTime(card.at, now) : null;
  const flagged = status?.tone === "attention" || status?.tone === "danger" ? status.tone : null;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={[bot.name, bot.role, card.preview, time].filter(Boolean).join(", ")} accessibilityHint="Opens the chat" onPress={onPress}
      style={({ pressed }) => [styles.card, { backgroundColor: speakerTint(bot.id, bot.avatar, scheme) }, pressed && styles.pressed]}>
      <View style={styles.top}>
        <SpeakerAvatar botId={bot.id} avatar={bot.avatar} name={bot.name} size={56} state={card.face} />
        {card.at ? <Text style={styles.time} numberOfLines={1}>{shortTime(card.at, now)}</Text> : null}
      </View>
      <View>
        <Text style={styles.name} numberOfLines={1}>{bot.name}</Text>
        <Text style={[styles.preview, flagged && { color: colors.tones[flagged].text }]} numberOfLines={2}>{card.preview}</Text>
      </View>
    </Pressable>
  );
}

const createStyles = (theme: Theme) => ({
  grid: { flexDirection: "row" as const, flexWrap: "wrap" as const, marginHorizontal: layout.gutter - spacing.xs - 1 },
  cell: { padding: spacing.xs + 1 },
  card: { height: 158, borderRadius: radii.xl, padding: spacing.lg, justifyContent: "space-between" as const },
  pressed: { opacity: 0.6 },
  top: { flexDirection: "row" as const, justifyContent: "space-between" as const, gap: spacing.sm },
  time: { ...type.caption, color: theme.colors.textMuted, flexShrink: 1 },
  name: { ...type.headline, color: theme.colors.text },
  preview: { ...type.footnote, color: theme.colors.textMuted, height: type.footnote.lineHeight * 2 },
  create: { alignItems: "center" as const, justifyContent: "center" as const, gap: spacing.xs, backgroundColor: theme.colors.composer },
  createText: { ...type.subheadline, color: theme.colors.textMuted }
});
