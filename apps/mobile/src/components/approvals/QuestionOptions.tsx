import { Pressable, Text, View } from "react-native";
import type { QuestionOptionsProps } from "@/types/questionDraft.types";
import type { Theme } from "@/types/theme.types";
import { radii, spacing, type } from "@/theme/tokens";
import { useTheme } from "@/hooks/useTheme";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { Icon } from "@/components/common/Icon";

const marks = {
  single: { on: "radio-button-on", off: "radio-button-off" },
  multiple: { on: "checkbox", off: "square-outline" }
} as const;

/** Each answer is its own outlined button led by a radio or checkbox, so it reads as something to tap. */
export function QuestionOptions({ label, options, multiple, disabled }: QuestionOptionsProps) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const mark = marks[multiple ? "multiple" : "single"];
  return (
    <View style={styles.group} accessibilityRole={multiple ? undefined : "radiogroup"} accessibilityLabel={label}>
      {options.map(({ key, text, selected, onPress }) => (
        <Pressable key={key} disabled={disabled} onPress={onPress} accessibilityRole={multiple ? "checkbox" : "radio"}
          accessibilityState={{ checked: selected, disabled }} accessibilityLabel={text}
          style={({ pressed }) => [styles.option, selected && styles.selected, pressed && styles.pressed, disabled && styles.disabled]}>
          <Icon name={selected ? mark.on : mark.off} size={22} color={selected ? colors.accent : colors.textMuted} />
          <Text style={styles.label}>{text}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const createStyles = (theme: Theme) => ({
  group: { gap: spacing.sm },
  option: { minHeight: 50, flexDirection: "row" as const, alignItems: "center" as const, gap: spacing.md, paddingHorizontal: spacing.md + 2, paddingVertical: spacing.sm + 2,
    borderRadius: radii.md, borderWidth: 1, borderColor: theme.colors.textTertiary, backgroundColor: theme.colors.surface },
  selected: { borderColor: theme.colors.accent, backgroundColor: theme.colors.accentFill },
  pressed: { backgroundColor: theme.colors.pressed },
  disabled: { opacity: 0.5 },
  label: { ...type.callout, flex: 1, color: theme.colors.text }
});
