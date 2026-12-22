import { Text, View } from "react-native";
import type { AboutInfoRowProps } from "@/types/appAbout.types";
import type { Theme } from "@/types/theme.types";
import { layout, spacing, type } from "@/theme/tokens";
import { useThemedStyles } from "@/hooks/useThemedStyles";

/** Diagnostic IDs must remain fully visible and selectable rather than truncated in a trailing list value. */
export function AboutInfoRow({ row }: AboutInfoRowProps) {
  const styles = useThemedStyles(createStyles);
  return <View style={styles.row}>
    <Text style={styles.label}>{row.label}</Text>
    <Text selectable style={styles.value}>{row.value}</Text>
  </View>;
}

const createStyles = (theme: Theme) => ({
  row: { minHeight: layout.rowHeight, flexDirection: "row" as const, flexWrap: "wrap" as const, alignItems: "center" as const, justifyContent: "space-between" as const,
    paddingHorizontal: layout.gutter, paddingVertical: spacing.sm + 2, columnGap: spacing.md, rowGap: spacing.xxs },
  label: { ...type.body, color: theme.colors.text },
  value: { ...type.callout, color: theme.colors.textMuted }
});
