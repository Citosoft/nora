import { Pressable, Text, View } from "react-native";
import type { BotCard } from "@/types/bot.types";
import type { Theme } from "@/types/theme.types";
import { layout, spacing, type } from "@/theme/tokens";
import { listTime, relativeTime } from "@/state/relativeTime";
import { useTheme } from "@/hooks/useTheme";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { SpeakerAvatar } from "@/components/common/SpeakerAvatar";
import { StatusDot } from "@/components/common/StatusDot";

interface BotRowProps {
  card: BotCard;
  /** The workspace a workspace bot belongs to; null for bots available everywhere. */
  workspaceName: string | null;
  unread: boolean;
  now: Date;
  onOpen: () => void;
  onOpenProfile: () => void;
}

/** A bot as a messaging app lists a person: face, name, last message and when. */
export function BotRow({ card, workspaceName, unread, now, onOpen, onOpenProfile }: BotRowProps) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const { bot, status } = card;
  const flagged = status?.tone === "attention" || status?.tone === "danger" ? status.tone : null;
  return (
    <Pressable accessibilityRole="button" accessibilityHint="Opens the chat. Long press for the profile."
      accessibilityLabel={[bot.name, unread ? "Unread" : null, workspaceName, card.preview, card.at ? relativeTime(card.at, now) : null].filter(Boolean).join(", ")}
      onPress={onOpen} onLongPress={onOpenProfile} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <SpeakerAvatar botId={bot.id} avatar={bot.avatar} name={bot.name} size={46} state={card.face} solid />
      <View style={styles.texts}>
        <View style={styles.top}>
          <Text style={styles.name} numberOfLines={1}>{bot.name}{workspaceName ? <Text style={styles.workspace}>  {workspaceName}</Text> : null}</Text>
          {unread ? <StatusDot tone="active" size={9} /> : null}
          <Text style={styles.time}>{card.at ? listTime(card.at, now) : ""}</Text>
        </View>
        <Text style={[styles.preview, unread && { color: colors.text }, flagged && { color: colors.tones[flagged].text }]} numberOfLines={1}>{card.preview}</Text>
      </View>
    </Pressable>
  );
}

const createStyles = (theme: Theme) => ({
  row: { height: layout.botRowHeight, flexDirection: "row" as const, alignItems: "center" as const, gap: spacing.md + 2, paddingHorizontal: layout.gutter + spacing.xs },
  pressed: { opacity: 0.6 },
  texts: { flex: 1, minWidth: 0, gap: 2 },
  top: { flexDirection: "row" as const, alignItems: "center" as const, gap: spacing.sm },
  name: { ...type.body, fontWeight: "500" as const, flexShrink: 1, color: theme.colors.text },
  workspace: { ...type.footnote, color: theme.colors.textMuted },
  time: { ...type.footnote, color: theme.colors.textMuted, marginLeft: "auto" as const },
  preview: { ...type.subheadline, color: theme.colors.textMuted }
});
