import { useId } from "react";
import { Animated } from "react-native";
import Svg, { Defs, LinearGradient, Path, RadialGradient, Stop } from "react-native-svg";
import { NORA_MARK, NORA_MARK_COLORS } from "@shared/brand/noraMark";
import type { BrandTileProps } from "@/types/brandTile.types";
import { useEntrance } from "@/hooks/useEntrance";

export const brandTileViewBox = `0 0 ${NORA_MARK.size} ${NORA_MARK.size}`;

/** The soft rounded shape of Nora's head, lit from the top left. Decorative: label the view around it where it needs a name. */
export function BrandTile({ size, stops, enter = false, children }: BrandTileProps) {
  const id = useId();
  const { gradient: { stops: _, ...line }, shine } = NORA_MARK_COLORS;
  return (
    <Animated.View accessible={false} importantForAccessibility="no-hide-descendants" pointerEvents="none" style={[{ width: size, height: size }, useEntrance(enter)]}>
      <Svg viewBox={brandTileViewBox} width={size} height={size}>
        <Defs>
          <LinearGradient id={`${id}head`} gradientUnits="userSpaceOnUse" {...line}>
            {stops.map(({ offset, color }) => <Stop key={offset} offset={offset} stopColor={color} />)}
          </LinearGradient>
          <RadialGradient id={`${id}shine`} gradientUnits="userSpaceOnUse" cx={shine.cx} cy={shine.cy} r={shine.r}>
            <Stop offset={0} stopColor={shine.color} stopOpacity={shine.opacity} />
            <Stop offset={1} stopColor={shine.color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Path d={NORA_MARK.head} fill={`url(#${id}head)`} />
        <Path d={NORA_MARK.head} fill={`url(#${id}shine)`} />
      </Svg>
      {children}
    </Animated.View>
  );
}
