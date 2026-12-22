import { Text, View } from "react-native";
import type { UsageTone } from "@shared/types/usage.types";
import type { Theme, ThemeColors } from "@/types/theme.types";
import type { UsageMeter } from "@/types/providerUsage.types";
import { layout, radii, spacing, type } from "@/theme/tokens";
import { useTheme } from "@/hooks/useTheme";
import { useThemedStyles } from "@/hooks/useThemedStyles";

const toneColors = (colors: ThemeColors): Record<UsageTone, { bar: string; text: string }> => ({
  normal: { bar: colors.accent, text: colors.text },
  warning: { bar: colors.tones.attention.solid, text: colors.tones.attention.text },
  critical: { bar: colors.tones.danger.solid, text: colors.tones.danger.text }
});

/** One plan limit: its name, how much is used, a bar and when it resets. */
export function UsageMeterRow({ meter }: { meter: UsageMeter }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const tone = toneColors(colors)[meter.tone];
  return (
    <View style={styles.row} accessible accessibilityRole="progressbar" accessibilityLabel={`${meter.label}, ${meter.percentUsed}% used, ${meter.resets}`}
      accessibilityValue={{ min: 0, max: 100, now: meter.percentUsed }}>
      <View style={styles.line}>
        <Text style={styles.label} numberOfLines={1}>{meter.label}</Text>
        <Text style={[styles.used, { color: tone.text }]}>{meter.percentUsed}% used</Text>
      </View>
      <View style={styles.track}>
        <View style={[styles.bar, { width: `${meter.percentUsed}%`, backgroundColor: tone.bar }]} />
      </View>
      <Text style={styles.resets}>{meter.resets}</Text>
    </View>
  );
}

const createStyles = (theme: Theme) => ({
  row: { paddingHorizontal: layout.gutter, paddingVertical: spacing.md, gap: spacing.sm },
  line: { flexDirection: "row" as const, alignItems: "baseline" as const, gap: spacing.md },
  label: { ...type.body, flex: 1, color: theme.colors.text },
  used: { ...type.subheadline, fontWeight: "600" as const, fontVariant: ["tabular-nums" as const] },
  track: { height: 8, borderRadius: radii.pill, backgroundColor: theme.colors.separator, overflow: "hidden" as const },
  bar: { height: 8, borderRadius: radii.pill },
  resets: { ...type.footnote, color: theme.colors.textMuted }
});
