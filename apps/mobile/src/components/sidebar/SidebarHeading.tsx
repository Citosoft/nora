import type { ReactNode } from "react";
import { Text, View } from "react-native";
import type { Theme } from "@/types/theme.types";
import { spacing, type } from "@/theme/tokens";
import { useThemedStyles } from "@/hooks/useThemedStyles";

/** Inset of sidebar text from the drawer edge, aligned with the rows' icons. */
export const sidebarTextInset = spacing.md + 2;

/** A muted group title in the sidebar ("Bots", "Today") with an optional control beside it. */
export function SidebarHeading({ title, action }: { title: string; action?: ReactNode }) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.row}>
      <Text style={styles.heading} accessibilityRole="header" numberOfLines={1}>{title}</Text>
      {action}
    </View>
  );
}

/** The sidebar's quieter line for loading and empty states. */
export function SidebarNote({ text }: { text: string }) {
  const styles = useThemedStyles(createStyles);
  return <Text style={styles.note}>{text}</Text>;
}

const createStyles = (theme: Theme) => ({
  row: { minHeight: 36, flexDirection: "row" as const, alignItems: "center" as const, justifyContent: "space-between" as const, gap: spacing.md, paddingHorizontal: sidebarTextInset },
  heading: { ...type.footnote, fontWeight: "600" as const, color: theme.colors.textMuted, flexShrink: 1 },
  note: { ...type.subheadline, color: theme.colors.textMuted, paddingHorizontal: sidebarTextInset, paddingVertical: spacing.xs }
});
