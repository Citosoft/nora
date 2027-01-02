import { Pressable, Text, View } from "react-native";
import type { PromptCardProps } from "@/types/connectors.types";
import type { Theme } from "@/types/theme.types";
import { hairline, layout, radii, spacing, type } from "@/theme/tokens";
import { useTheme } from "@/hooks/useTheme";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { Icon } from "@/components/common/Icon";
import { IconTile } from "@/components/common/IconTile";

/** Something waiting on the user: what it is, then how to answer it. */
export function PromptCard({ icon, title, summary, accessibilityLabel, fold, children }: PromptCardProps) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const header = (
    <>
      <IconTile icon={icon} color={colors.tones.attention.solid} size={layout.iconTile} />
      <View style={styles.headerText}>
        <Text style={styles.title} accessibilityRole="header" numberOfLines={fold?.folded ? 1 : 3}>{title}</Text>
        <Text style={styles.muted} numberOfLines={1}>{summary}</Text>
      </View>
      {fold ? <Icon name={fold.folded === Boolean(fold.docked) ? "chevron-up" : "chevron-down"} size={18} color={colors.textMuted} /> : null}
    </>
  );
  return (
    <View style={styles.card} accessibilityLabel={accessibilityLabel}>
      {fold ? (
        <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} accessibilityState={{ expanded: !fold.folded }} onPress={fold.onToggle}
          style={({ pressed }) => [styles.header, pressed && styles.pressed]}>{header}</Pressable>
      ) : <View style={styles.header}>{header}</View>}
      {/* Folding only hides the body, so a half-finished answer is still there when the card opens again. */}
      <View style={fold?.folded ? styles.hidden : styles.body}>{children}</View>
    </View>
  );
}

const createStyles = (theme: Theme) => ({
  card: { borderRadius: radii.xl, backgroundColor: theme.colors.surface, padding: spacing.lg, gap: spacing.md,
    borderWidth: hairline, borderColor: theme.colors.cardBorder, boxShadow: `0px 2px 14px ${theme.colors.shadow}` },
  header: { flexDirection: "row" as const, alignItems: "center" as const, gap: spacing.md },
  pressed: { opacity: 0.6 },
  headerText: { flex: 1, minWidth: 0, gap: spacing.xxs },
  body: { gap: spacing.md },
  hidden: { display: "none" as const },
  title: { ...type.headline, color: theme.colors.text },
  muted: { ...type.footnote, color: theme.colors.textMuted }
});
