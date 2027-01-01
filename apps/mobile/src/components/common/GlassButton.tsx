import { Pressable, StyleSheet, View } from "react-native";
import type { GlassButtonProps } from "@/types/glass.types";
import { liquidGlass } from "@/platform/liquidGlass";
import { Glass } from "./Glass";

/** A pressable piece of glass. Liquid Glass reacts to touch by itself; elsewhere the button dims. */
export function GlassButton({ label, onPress, disabled = false, hint, state, tint, fill, style, outerStyle, children }: GlassButtonProps) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint} accessibilityState={{ ...state, disabled }} disabled={disabled}
      onPress={onPress} hitSlop={4} style={({ pressed }) => [outerStyle, !liquidGlass && pressed && styles.pressed]}>
      <Glass interactive tint={tint} fill={fill} pointerEvents={disabled ? "none" : "auto"} style={[styles.glass, style]}>
        <View style={[styles.content, disabled && styles.disabled]}>{children}</View>
      </Glass>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  glass: { flexGrow: 1, borderRadius: 999, justifyContent: "center" },
  content: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, maxWidth: "100%" },
  pressed: { opacity: 0.6 },
  disabled: { opacity: 0.4 }
});
