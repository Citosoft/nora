import { Pressable, Text, View } from "react-native";
import type { SegmentedControlProps } from "@/types/listUi.types";
import type { Theme } from "@/types/theme.types";
import { radii, spacing, type } from "@/theme/tokens";
import { haptics } from "@/platform/haptics";
import { useThemedStyles } from "@/hooks/useThemedStyles";

/** Two or three short alternatives in one capsule, for a setting's row. */
export function SegmentedControl<Id extends string>({ label, options, selectedId, onSelect, disabled = false }: SegmentedControlProps<Id>) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={[styles.track, disabled && styles.disabled]} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map((option) => {
        const selected = option.id === selectedId;
        return (
          <Pressable key={option.id} accessibilityRole="radio" aria-checked={selected} aria-disabled={disabled} disabled={disabled} hitSlop={{ top: 6, bottom: 6 }}
            onPress={() => { if (selected) return; haptics.select(); onSelect(option.id); }}
            style={({ pressed }) => [styles.segment, selected && styles.selected, pressed && !selected && styles.pressed]}>
            <Text style={[styles.text, selected && styles.selectedText]} numberOfLines={1}>{option.text}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const createStyles = (theme: Theme) => ({
  track: { flexDirection: "row" as const, padding: 3, borderRadius: radii.pill, backgroundColor: theme.colors.pressed },
  segment: { minHeight: 32, justifyContent: "center" as const, paddingHorizontal: spacing.md, borderRadius: radii.pill },
  selected: { backgroundColor: theme.scheme === "dark" ? theme.colors.textTertiary : theme.colors.surface, boxShadow: `0 1px 3px ${theme.colors.shadow}` },
  pressed: { opacity: 0.5 },
  disabled: { opacity: 0.45 },
  text: { ...type.subheadline, color: theme.colors.textMuted },
  selectedText: { fontWeight: "500" as const, color: theme.colors.text }
});
