import { useId } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { useTheme } from "@/hooks/useTheme";

/** Fills its parent, fading content into the page colour towards that edge of the screen so floating controls and titles stay readable over it. */
export function EdgeFade({ edge = "top" }: { edge?: "top" | "bottom" }) {
  const { colors } = useTheme();
  // Several fades can be mounted at once, and on the web a shared id would point at whichever came first.
  const id = `edge-fade-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id={id} x1="0" y1={edge === "top" ? "1" : "0"} x2="0" y2={edge === "top" ? "0" : "1"}>
            <Stop offset="0" stopColor={colors.background} stopOpacity={0} />
            <Stop offset="0.6" stopColor={colors.background} stopOpacity={0.92} />
            <Stop offset="1" stopColor={colors.background} stopOpacity={1} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}
