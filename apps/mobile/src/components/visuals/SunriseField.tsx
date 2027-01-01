import { memo, useId, useState } from "react";
import { Animated, Image, StyleSheet, View, type LayoutChangeEvent } from "react-native";
import Svg, { Defs, Ellipse, LinearGradient, RadialGradient, Rect, Stop } from "react-native-svg";
import type { SunriseFieldProps, SunriseGlow } from "@/types/sunrise.types";
import { useDrift } from "@/hooks/useDrift";
import { useTheme } from "@/hooks/useTheme";
import { glowFalloff, sunriseGlows } from "@/visuals/sunrise";
import grain from "../../../assets/grain.png";

const grainOpacity = { light: 0.5, dark: 0.55 } as const;

/** The website's grainy sunrise: drifting lights under film grain, melting into the page at the bottom. Each light is drawn once and
 * moved by the native driver, so nothing re-renders while it drifts. Decorative and hidden from accessibility. */
export function SunriseField({ style, bottomFade = 0.4, intensity = 1 }: SunriseFieldProps) {
  const id = useId();
  const { colors, scheme } = useTheme();
  const [width, setWidth] = useState(0);
  const onLayout = (event: LayoutChangeEvent): void => setWidth(event.nativeEvent.layout.width);
  return (
    <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" style={[styles.field, style]} onLayout={onLayout}>
      <View style={[StyleSheet.absoluteFill, { opacity: intensity }]}>
        {sunriseGlows.map((glow) => <Glow key={glow.id} glow={glow} color={glow.color[scheme]} width={width} />)}
        <Image source={grain} resizeMode="repeat" style={[styles.grain, { opacity: grainOpacity[scheme] }]} />
      </View>
      <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none" style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id={`${id}fade`} x1={0} y1={0} x2={0} y2={1}>
            <Stop offset={1 - bottomFade} stopColor={colors.background} stopOpacity={0} />
            <Stop offset={1 - bottomFade * 0.45} stopColor={colors.background} stopOpacity={0.62} />
            <Stop offset={1} stopColor={colors.background} stopOpacity={1} />
          </LinearGradient>
        </Defs>
        <Rect width={100} height={100} fill={`url(#${id}fade)`} />
      </Svg>
    </View>
  );
}

const Glow = memo(function Glow({ glow, color, width }: { glow: SunriseGlow; color: string; width: number }) {
  const id = useId();
  return (
    <Animated.View style={[StyleSheet.absoluteFill, useDrift(width * glow.drift, glow.driftMs)]}>
      {/* Lights reach past the field's sides, so the drift never uncovers an edge. */}
      <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none" style={styles.glow}>
        <Defs>
          <RadialGradient id={`${id}glow`} cx="50%" cy="50%" r="50%">
            {glowFalloff.map(([offset, strength]) => <Stop key={offset} offset={offset} stopColor={color} stopOpacity={strength * glow.opacity} />)}
          </RadialGradient>
        </Defs>
        <Ellipse cx={glow.cx} cy={glow.cy} rx={glow.rx} ry={glow.ry} fill={`url(#${id}glow)`} />
      </Svg>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  field: { overflow: "hidden" },
  glow: { overflow: "visible" },
  grain: { ...StyleSheet.absoluteFill, width: "100%", height: "100%" }
});
