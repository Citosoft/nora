import { Pressable, Text } from "react-native";
import type { IconName } from "@/types/icon.types";
import type { Theme } from "@/types/theme.types";
import { spacing, type } from "@/theme/tokens";
import { useTheme } from "@/hooks/useTheme";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { Icon } from "@/components/common/Icon";

/** The small text control at the end of a heading. */
export function HeadingAction({ label, icon, accessibilityLabel, onPress }: { label: string; icon?: IconName; accessibilityLabel: string; onPress: () => void }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} hitSlop={spacing.sm} style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
      <Text style={styles.label} numberOfLines={1}>{label}</Text>
      {icon ? <Icon name={icon} size={13} color={colors.textMuted} /> : null}
    </Pressable>
  );
}

const createStyles = (theme: Theme) => ({
  action: { minHeight: 32, maxWidth: 190, flexShrink: 1, flexDirection: "row" as const, alignItems: "center" as const, gap: spacing.xs },
  pressed: { opacity: 0.5 },
  label: { ...type.footnote, color: theme.colors.textMuted, flexShrink: 1 }
});
