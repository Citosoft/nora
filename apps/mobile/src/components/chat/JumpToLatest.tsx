import { Pressable } from "react-native";
import type { Theme } from "@/types/theme.types";
import { hairline, spacing } from "@/theme/tokens";
import { useTheme } from "@/hooks/useTheme";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { Icon } from "@/components/common/Icon";

export function JumpToLatest({ visible, onPress }: { visible: boolean; onPress: () => void }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  if (!visible) return null;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Jump to the latest message" onPress={onPress} hitSlop={spacing.sm} style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
      <Icon name="arrow-down" size={19} color={colors.text} />
    </Pressable>
  );
}

const createStyles = (theme: Theme) => ({
  button: { position: "absolute" as const, bottom: spacing.md, alignSelf: "center" as const, width: 38, height: 38, borderRadius: 19, alignItems: "center" as const, justifyContent: "center" as const,
    backgroundColor: theme.colors.surface, borderWidth: hairline, borderColor: theme.colors.separator, boxShadow: `0px 2px 10px ${theme.colors.shadow}` },
  pressed: { opacity: 0.6 }
});
