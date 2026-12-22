import { Pressable, View } from "react-native";
import type { Theme } from "@/types/theme.types";
import type { IconName } from "@/types/icon.types";
import { layout, spacing } from "@/theme/tokens";
import { shareText } from "@/platform/shareText";
import { useCopy } from "@/hooks/useCopy";
import { useTheme } from "@/hooks/useTheme";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { Icon } from "@/components/common/Icon";

/** Copy and share, under the reply that closes a turn. */
export function MessageActions({ text }: { text: string }) {
  const styles = useThemedStyles(createStyles);
  const { copied, copy } = useCopy(text);
  return (
    <View style={styles.row}>
      <Action label={copied ? "Copied" : "Copy reply"} icon={copied ? "checkmark" : "copy-outline"} onPress={copy} />
      {shareText ? <Action label="Share reply" icon="share-outline" onPress={() => void shareText?.(text)} /> : null}
    </View>
  );
}

function Action({ label, icon, onPress }: { label: string; icon: IconName; onPress: () => void }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={{ top: 6, bottom: 6 }} style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
      <Icon name={icon} size={18} color={colors.textMuted} />
    </Pressable>
  );
}

const createStyles = (_theme: Theme) => ({
  // Pulled left so the first glyph lines up with the text above it.
  row: { flexDirection: "row" as const, marginLeft: -spacing.md, marginTop: -spacing.xs },
  action: { width: layout.minTouchTarget, height: 34, alignItems: "center" as const, justifyContent: "center" as const },
  pressed: { opacity: 0.5 }
});
