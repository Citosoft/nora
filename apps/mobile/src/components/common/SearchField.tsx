import { useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import type { Theme } from "@/types/theme.types";
import { hairline, radii, spacing, type } from "@/theme/tokens";
import { composerInput } from "@/platform/composerInput";
import { useTheme } from "@/hooks/useTheme";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { Icon } from "./Icon";

interface SearchFieldProps {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  /** Taller and without its own fill, for a floating capsule that provides both. */
  floating?: boolean;
}

/** iOS search field: magnifier, rounded fill and a clear button while there is text. */
export function SearchField({ value, onChange, placeholder, floating = false }: SearchFieldProps) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={[styles.field, floating && styles.floating, focused && !floating && styles.focused]}>
      <Icon name="search" size={17} color={colors.textMuted} />
      <TextInput value={value} onChangeText={onChange} placeholder={placeholder} accessibilityLabel={placeholder} placeholderTextColor={colors.textMuted}
        onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} style={[styles.input, composerInput.style]} autoCapitalize="none" autoCorrect={false} returnKeyType="search" />
      {value ? (
        <Pressable onPress={() => onChange("")} accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={8}>
          <Icon name="close-circle" size={17} color={colors.textMuted} />
        </Pressable>
      ) : null}
    </View>
  );
}

const createStyles = (theme: Theme) => ({
  field: { height: 40, flexDirection: "row" as const, alignItems: "center" as const, gap: spacing.xs + 2, paddingHorizontal: spacing.md,
    borderRadius: radii.sm + 2, backgroundColor: theme.colors.searchFill,
    borderWidth: hairline, borderColor: "transparent" },
  floating: { height: 48, paddingHorizontal: spacing.lg, gap: spacing.md, backgroundColor: "transparent" },
  focused: { borderColor: theme.colors.textTertiary },
  input: { ...type.input, flex: 1, minWidth: 0, color: theme.colors.text, paddingVertical: 0 }
});
