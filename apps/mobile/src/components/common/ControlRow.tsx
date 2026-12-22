import { Text, View } from "react-native";
import type { ControlRowProps } from "@/types/listUi.types";
import type { Theme } from "@/types/theme.types";
import { layout, spacing, type } from "@/theme/tokens";
import { useTheme } from "@/hooks/useTheme";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { Icon } from "./Icon";

/** A list cell whose control is operated in place; the cell itself is not pressable, so the control stays reachable on its own. */
export function ControlRow({ title, subtitle, icon, children }: ControlRowProps) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      {icon ? <View style={styles.icon}><Icon name={icon} size={22} color={colors.text} /></View> : null}
      <View style={styles.texts}>
        <Text style={styles.title}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
      {children}
    </View>
  );
}

const createStyles = (theme: Theme) => ({
  row: { minHeight: layout.rowHeight, flexDirection: "row" as const, flexWrap: "wrap" as const, alignItems: "center" as const, gap: spacing.md,
    paddingHorizontal: layout.gutter, paddingVertical: spacing.md },
  icon: { width: layout.rowIcon, alignItems: "center" as const },
  texts: { flexGrow: 1, flexShrink: 1, flexBasis: 90, gap: 1 },
  title: { ...type.body, color: theme.colors.text },
  subtitle: { ...type.subheadline, color: theme.colors.textMuted }
});
