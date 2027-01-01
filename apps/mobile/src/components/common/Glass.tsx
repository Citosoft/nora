import { View } from "react-native";
import { GlassView } from "expo-glass-effect";
import type { GlassProps } from "@/types/glass.types";
import { hairline } from "@/theme/tokens";
import { glassBlurs, glassStyle } from "@/platform/glassStyle";
import { liquidGlass } from "@/platform/liquidGlass";
import { useTheme } from "@/hooks/useTheme";

/**
 * The material of floating controls: Apple's Liquid Glass where the device has it, frosted on the web, a plain fill elsewhere.
 * Fade what is inside it rather than the glass: iOS stops drawing Liquid Glass in a see-through view.
 */
export function Glass({ children, style, tint, fill, readable = false, interactive = false, ...props }: GlassProps) {
  const { colors, scheme } = useTheme();
  if (liquidGlass) {
    return <GlassView {...props} glassEffectStyle="regular" colorScheme={scheme} tintColor={tint} isInteractive={interactive} style={style}>{children}</GlassView>;
  }
  const border = tint || fill ? null : { borderWidth: hairline, borderColor: colors.separator };
  const surface = readable && !glassBlurs ? colors.composer : colors.glassControl;
  return <View {...props} style={[glassStyle, border, { backgroundColor: tint ?? fill ?? surface }, style]}>{children}</View>;
}
