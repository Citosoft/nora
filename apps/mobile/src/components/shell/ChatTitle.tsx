import { Text, View } from "react-native";
import type { ChatTitleProps } from "@/types/sidebar.types";
import { SpeakerAvatar } from "@/components/common/SpeakerAvatar";
import { botFace } from "@/state/botCards";
import { Glass } from "@/components/common/Glass";
import { GlassButton } from "@/components/common/GlassButton";
import { Icon } from "@/components/common/Icon";
import { useTheme } from "@/hooks/useTheme";
import type { Theme } from "@/types/theme.types";
import { radii, spacing, type } from "@/theme/tokens";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { StatusDot } from "@/components/common/StatusDot";

/** The chat's title in the top bar, with its state underneath while the agent is busy or needs you. Tapping a bot, shown with its face, opens its profile. */
export function ChatTitle({ title, status, bot, onOpenProfile, onOpenActions }: ChatTitleProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const shown = status !== null && status.tone !== "neutral" && status.tone !== "success" ? status : null;
  const onPress = bot ? onOpenProfile : onOpenActions;
  const content = (
    <>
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
    </>
  );
  const shape = [styles.capsule, bot && styles.withFace];
  return onPress ? (
    <GlassButton label={`${title}. ${bot ? "Opens its profile" : "Rename or archive"}`} onPress={onPress} outerStyle={styles.outer} style={shape}>{content}</GlassButton>
  ) : <Glass style={[styles.outer, styles.row, shape]}>{content}</Glass>;
}

const createStyles = (theme: Theme) => ({
  outer: { maxWidth: "100%" as const },
  row: { flexDirection: "row" as const, alignItems: "center" as const, gap: spacing.sm },
  capsule: { height: 46, paddingHorizontal: spacing.lg, borderRadius: radii.pill },
  withFace: { paddingLeft: spacing.sm },
  box: { flexShrink: 1, minWidth: 0 },
  centred: { alignItems: "center" as const },
  titleRow: { maxWidth: "100%" as const, flexDirection: "row" as const, alignItems: "center" as const, gap: spacing.xs },
  title: { flexShrink: 1, ...type.headline, color: theme.colors.text },
  status: { flexDirection: "row" as const, alignItems: "center" as const, gap: spacing.xs + 1 },
  statusText: { ...type.caption, color: theme.colors.textMuted }
});
