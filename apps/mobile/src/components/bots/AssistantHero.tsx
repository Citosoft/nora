import { Pressable, Text, View } from "react-native";
import type { BotCard } from "@/types/bot.types";
import type { Theme } from "@/types/theme.types";
import { spacing, type } from "@/theme/tokens";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { SpeakerAvatar } from "@/components/common/SpeakerAvatar";
import { StatusDot } from "@/components/common/StatusDot";

/** Nora, large and centred above the bots: she is the app's own assistant rather than one of the list. */
export function AssistantHero({ card, unread, onOpen, onOpenProfile }: { card: BotCard; unread: boolean; onOpen: () => void; onOpenProfile: () => void }) {
  const styles = useThemedStyles(createStyles);
  const { bot, status, face } = card;
  const shown = status && (status.tone === "active" || status.tone === "attention" || status.tone === "danger") ? status : null;
  return (
    <View style={styles.hero}>
      <Pressable accessibilityRole="button" accessibilityLabel={[bot.name, bot.role, shown?.label, unread ? "Unread" : null].filter(Boolean).join(", ")}
        accessibilityHint="Opens the chat. Long press for the profile." onPress={onOpen} onLongPress={onOpenProfile} style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
        <SpeakerAvatar botId={bot.id} avatar={bot.avatar} name={bot.name} size={92} state={face} solid />
        <View style={styles.label}>
          <Text style={styles.name}>{bot.name}</Text>
          {unread ? <StatusDot tone="active" size={9} /> : null}
        </View>
        {shown ? <Text style={styles.status}>{shown.label}</Text> : null}
      </Pressable>
    </View>
  );
}

const createStyles = (theme: Theme) => ({
  hero: { alignItems: "center" as const, paddingTop: spacing.xl, paddingBottom: spacing.xl },
  button: { alignItems: "center" as const, gap: spacing.md, paddingHorizontal: spacing.xl },
  pressed: { opacity: 0.6 },
  label: { flexDirection: "row" as const, alignItems: "center" as const, gap: spacing.sm },
  name: { ...type.subheadline, color: theme.colors.text },
  status: { ...type.footnote, color: theme.colors.textMuted, marginTop: -spacing.sm }
});
