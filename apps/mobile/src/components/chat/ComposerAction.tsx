import { ActivityIndicator, Pressable, View } from "react-native";
import type { ComposerActionProps } from "@/types/composer.types";
import { layout, spacing } from "@/theme/tokens";
import { useTheme } from "@/hooks/useTheme";
import { GlassButton } from "@/components/common/GlassButton";
import { Icon } from "@/components/common/Icon";

const circle = 36;
/** As tall as the slim field it sits beside. */
const standaloneSize = layout.minTouchTarget + spacing.xxs * 2;

/** A 36pt circle inside a full 44pt touch target, so the card's bottom row stays slim. */
export function ComposerAction({ label, icon, busy, disabled, onPress, filled = false, standalone = false, active = false }: ComposerActionProps) {
  const { colors } = useTheme();
  const solid = filled && (!disabled || busy);
  const color = active ? colors.tones.danger.solid : solid ? colors.background : standalone ? colors.text : colors.textMuted;
  const background = active ? colors.tones.danger.background : solid ? colors.text : filled ? colors.fill : "transparent";
  const glyph = busy ? <ActivityIndicator size="small" color={color} /> : <Icon name={icon} size={icon === "stop" ? 15 : 22} color={color} />;
  if (standalone) return <GlassButton label={label} disabled={disabled || busy} state={{ busy }} onPress={onPress} style={{ width: standaloneSize, height: standaloneSize }}>{glyph}</GlassButton>;
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: disabled || busy, busy }} disabled={disabled || busy}
    onPress={onPress} style={({ pressed }) => ({ width: layout.minTouchTarget, height: layout.minTouchTarget, alignItems: "center", justifyContent: "center",
      opacity: pressed ? 0.6 : disabled && !busy && !filled ? 0.4 : 1 })}>
    <View style={{ width: circle, height: circle, borderRadius: circle / 2, alignItems: "center", justifyContent: "center", backgroundColor: background }}>
      {glyph}
    </View>
  </Pressable>;
}
