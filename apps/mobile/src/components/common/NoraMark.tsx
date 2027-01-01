import { Animated, StyleSheet } from "react-native";
import Svg, { Path } from "react-native-svg";
import { NORA_GLYPH, NORA_MARK } from "@shared/brand/noraMark";
import type { NoraMarkProps } from "@/types/noraMark.types";
import { useBlink } from "@/hooks/useBlink";
import { useEntrance } from "@/hooks/useEntrance";
import { useTheme } from "@/hooks/useTheme";
import { brandTileViewBox } from "./BrandTile";
import { GlassHead } from "./GlassHead";

/** Glass needs this many points to read; smaller marks have a plain outline. */
const minGlassSize = 24;

/** Nora's mark in clear glass, following the theme. Decorative: label the view around it where it needs a name. */
export function NoraMark({ size, blink = false, enter = false }: NoraMarkProps) {
  const { colors: { text }, scheme } = useTheme();
  const { head, eyes, bridge } = NORA_MARK;
  return (
    <Animated.View accessible={false} importantForAccessibility="no-hide-descendants" pointerEvents="none" style={[{ width: size, height: size }, useEntrance(enter)]}>
      {size >= minGlassSize ? <GlassHead size={size} color={text} scheme={scheme} /> : (
        <Svg viewBox={brandTileViewBox} width={size} height={size}>
          <Path d={head} transform={NORA_GLYPH.outlineTransform} fill="none" stroke={text} strokeWidth={NORA_GLYPH.outlineWidth} />
        </Svg>
      )}
      {/* The face is its own layer so the blink can run on the native driver. */}
      <Animated.View style={[StyleSheet.absoluteFill, useBlink(blink)]}>
        <Svg viewBox={brandTileViewBox} width={size} height={size}>
          <Path d={bridge.path} fill="none" stroke={text} strokeLinecap="round" strokeWidth={bridge.width} strokeOpacity={bridge.opacity} />
          <Path d={eyes.path} fill="none" stroke={text} strokeLinecap="round" strokeWidth={eyes.width} />
        </Svg>
      </Animated.View>
    </Animated.View>
  );
}
