import { ActivityIndicator, Pressable, View } from "react-native";
import type { ComposerActionProps } from "@/types/composer.types";
import { layout } from "@/theme/tokens";
import { useTheme } from "@/hooks/useTheme";
import { Icon } from "@/components/common/Icon";

const circle = 36;

/** A 36pt circle inside a full 44pt touch target, so the card's bottom row stays slim. */
export function ComposerAction({ label, icon, busy, disabled, onPress, filled = false, standalone = false, active = false }: ComposerActionProps) {
  const { colors } = useTheme();
  const solid = filled && (!disabled || busy);
  const color = active ? colors.tones.danger.solid : solid ? colors.background : standalone ? colors.text : colors.textMuted;
  const background = active ? colors.tones.danger.background : solid ? colors.text : filled ? colors.fill : standalone ? colors.composer : "transparent";
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: disabled || busy, busy }} disabled={disabled || busy}
    onPress={onPress} style={({ pressed }) => ({ width: layout.minTouchTarget, height: layout.minTouchTarget, alignItems: "center", justifyContent: "center",
      opacity: pressed ? 0.6 : disabled && !busy && !filled ? 0.4 : 1 })}>
    <View style={{ width: circle, height: circle, borderRadius: circle / 2, alignItems: "center", justifyContent: "center", backgroundColor: background }}>
      {busy ? <ActivityIndicator size="small" color={color} /> : <Icon name={icon} size={icon === "stop" ? 15 : 22} color={color} />}
    </View>
  </Pressable>;
}
