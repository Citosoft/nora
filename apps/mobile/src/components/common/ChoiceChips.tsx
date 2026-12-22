import { Pressable, Text, View } from "react-native";
import type { ChoiceChipsProps } from "@/types/providerPicker.types";
import type { Theme } from "@/types/theme.types";
import { radii, spacing, type } from "@/theme/tokens";
import { haptics } from "@/platform/haptics";
import { useThemedStyles } from "@/hooks/useThemedStyles";

/** A short set of alternatives visible at once; a choice that needs care is drawn in the attention colour. */
export function ChoiceChips({ label, options, selectedId, onSelect }: ChoiceChipsProps) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.group} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map((option) => {
        const selected = option.id === selectedId;
        return (
          <Pressable key={option.id} accessibilityRole="radio" accessibilityState={{ checked: selected }} onPress={() => { haptics.select(); onSelect(option.id); }}
            style={({ pressed }) => [styles.chip, selected && (option.warning ? styles.warning : styles.selected), pressed && styles.pressed]}>
            <Text style={[styles.text, option.warning && styles.warningText, selected && !option.warning && styles.selectedText]}>{option.text}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const createStyles = (theme: Theme) => ({
  group: { flexDirection: "row" as const, flexWrap: "wrap" as const, gap: spacing.sm },
  chip: { minHeight: 40, justifyContent: "center" as const, paddingHorizontal: spacing.lg, borderRadius: radii.pill, backgroundColor: theme.colors.fill },
  selected: { backgroundColor: theme.colors.accent },
  warning: { backgroundColor: theme.colors.tones.attention.background },
  pressed: { opacity: 0.6 },
  text: { ...type.subheadline, fontWeight: "500" as const, color: theme.colors.text },
  selectedText: { color: theme.colors.accentText },
  warningText: { color: theme.colors.tones.attention.text }
});
