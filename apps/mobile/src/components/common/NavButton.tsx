import { ActivityIndicator, StyleSheet, Text } from "react-native";
import type { NavButtonProps } from "@/types/navigationUi.types";
import { layout, spacing, type } from "@/theme/tokens";
import { useTheme } from "@/hooks/useTheme";
import { GlassButton } from "./GlassButton";
import { Icon } from "./Icon";

/** A navigation bar's glass control: a round glyph, or a capsule with a text action ("Done" is filled with the tint). */
export function NavButton({ label, icon, onPress, disabled = false, busy = false, prominent = false }: NavButtonProps) {
  const { colors } = useTheme();
  const color = prominent ? colors.accentText : colors.text;
  return (
    <GlassButton label={label} onPress={onPress} disabled={disabled || busy} state={{ busy }} tint={prominent ? colors.accent : undefined} style={[styles.base, !icon && styles.capsule]}>
      {busy ? <ActivityIndicator size="small" color={color} />
        : icon ? <Icon name={icon} size={23} color={color} />
        : <Text style={[styles.label, { color }, prominent && styles.prominent]}>{label}</Text>}
    </GlassButton>
  );
}

const styles = StyleSheet.create({
  base: { minWidth: layout.minTouchTarget, height: layout.minTouchTarget },
  capsule: { paddingHorizontal: spacing.lg },
  label: type.body,
  prominent: { fontWeight: "600" }
});
