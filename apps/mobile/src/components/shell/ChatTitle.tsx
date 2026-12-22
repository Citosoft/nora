import { Pressable, Text, View } from "react-native";
import type { ChatTitleProps } from "@/types/sidebar.types";
import { SpeakerAvatar } from "@/components/common/SpeakerAvatar";
import { botFace } from "@/state/botCards";
import { Icon } from "@/components/common/Icon";
import { useTheme } from "@/hooks/useTheme";
import type { Theme } from "@/types/theme.types";
import { radii, spacing, type } from "@/theme/tokens";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { StatusDot } from "@/components/common/StatusDot";

/** The chat's title in the top bar, with its state underneath while the agent is busy or needs you. A bot is a capsule with its face; tapping it opens its profile. */
export function ChatTitle({ title, status, bot, onOpenProfile, onOpenActions }: ChatTitleProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const shown = status !== null && status.tone !== "neutral" && status.tone !== "success" ? status : null;
  const onPress = bot ? onOpenProfile : onOpenActions;
  return (
    <Pressable accessibilityRole={onPress ? "button" : undefined} accessibilityLabel={onPress ? `${title}. ${bot ? "Opens its profile" : "Rename or archive"}` : undefined}
      disabled={!onPress} onPress={onPress} style={({ pressed }) => [styles.root, bot && styles.capsule, pressed && styles.pressed]}>
      {bot ? <SpeakerAvatar botId={bot.botId} avatar={bot.avatar} name={bot.name} size={34} state={status ? botFace(status.kind) : "idle"} /> : null}
      <View style={[styles.box, !bot && styles.centred]}>
        <View style={styles.titleRow}>
          <Text style={styles.title} numberOfLines={1} accessibilityRole="header">{title}</Text>
          {onPress && !bot ? <Icon name="chevron-down" size={14} color={colors.textMuted} /> : null}
        </View>
        {shown ? (
          <View style={styles.status}>
            <StatusDot tone={shown.tone} size={6} />
            <Text style={styles.statusText}>{shown.label}</Text>
          </View>
        ) : bot?.role ? <Text style={styles.statusText} numberOfLines={1}>{bot.role}</Text> : null}
      </View>
    </Pressable>
  );
}

const createStyles = (theme: Theme) => ({
  root: { flexDirection: "row" as const, alignItems: "center" as const, gap: spacing.sm, maxWidth: "100%" as const },
  capsule: { height: 46, paddingLeft: spacing.sm, paddingRight: spacing.lg, borderRadius: radii.pill, backgroundColor: theme.scheme === "dark" ? theme.colors.composer : theme.colors.fill },
  box: { flexShrink: 1, minWidth: 0 },
  centred: { alignItems: "center" as const },
  pressed: { opacity: 0.6 },
  titleRow: { maxWidth: "100%" as const, flexDirection: "row" as const, alignItems: "center" as const, gap: spacing.xs },
  title: { flexShrink: 1, ...type.headline, color: theme.colors.text },
  status: { flexDirection: "row" as const, alignItems: "center" as const, gap: spacing.xs + 1 },
  statusText: { ...type.caption, color: theme.colors.textMuted }
});
