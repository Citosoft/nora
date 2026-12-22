import type { ReactNode } from "react";
import { Text, View } from "react-native";
import type { HelpItem } from "@/types/help.types";
import type { Theme } from "@/types/theme.types";
import { layout, spacing, type } from "@/theme/tokens";
import { useThemedStyles } from "@/hooks/useThemedStyles";

/** A heading and a sentence or two beside a glyph or step number. */
export function HelpEntry({ item, leading }: { item: HelpItem; leading: ReactNode }) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.entry}>
      <View style={styles.leading}>{leading}</View>
      <View style={styles.texts}>
        <Text style={styles.title} accessibilityRole="header">{item.title}</Text>
        <Text style={styles.text}>{item.text}</Text>
      </View>
    </View>
  );
}

const createStyles = (theme: Theme) => ({
  entry: { flexDirection: "row" as const, gap: spacing.lg },
  leading: { width: layout.iconTile, alignItems: "center" as const },
  texts: { flex: 1, gap: spacing.xs, paddingTop: spacing.xxs },
  title: { ...type.headline, color: theme.colors.text },
  text: { ...type.callout, color: theme.colors.textMuted }
});
