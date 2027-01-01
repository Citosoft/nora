import { useId } from "react";
import Svg, { ClipPath, Defs, G, LinearGradient, Path, RadialGradient, Stop } from "react-native-svg";
import { NORA_GLASS, NORA_MARK } from "@shared/brand/noraMark";
import type { GlassHeadProps, GlassStops } from "@/types/noraMark.types";
import { brandTileViewBox } from "./BrandTile";

const light = "#FFFFFF";

/** A part's strength is folded into its stops, so every platform draws it the same way. */
function stopsOf(stops: GlassStops, color: string, strength = 1) {
  return stops.map(([offset, opacity]) => <Stop key={offset} offset={offset} stopColor={color} stopOpacity={opacity * strength} />);
}

/** Nora's head in clear glass, without its face; `color` is the text colour, which shades the edge. */
export function GlassHead({ size, color, scheme }: GlassHeadProps) {
  const id = useId();
  const { head } = NORA_MARK;
  const { sky, thickness, rim, edgeWidth, glint, bounce, highlight, [scheme]: strength } = NORA_GLASS;
  const url = (name: string) => `url(#${id}${name})`;
  return (
    <Svg viewBox={brandTileViewBox} width={size} height={size}>
      <Defs>
        <ClipPath id={`${id}head`}><Path d={head} /></ClipPath>
        <LinearGradient id={`${id}sky`} x1={sky.x1} y1={sky.y1} x2={sky.x2} y2={sky.y2}>{stopsOf(sky.stops, light, strength.sky)}</LinearGradient>
        <LinearGradient id={`${id}rim`} x1={rim.x1} y1={rim.y1} x2={rim.x2} y2={rim.y2}>{stopsOf(rim.stops, light, strength.rim)}</LinearGradient>
        <RadialGradient id={`${id}thickness`} cx={0.5} cy={0.5} r={thickness.r}>{stopsOf(thickness.stops, color)}</RadialGradient>
        <RadialGradient id={`${id}glint`} gradientUnits="userSpaceOnUse" cx={glint.at} cy={glint.at} r={glint.r}>{stopsOf(highlight.stops, light)}</RadialGradient>
        <RadialGradient id={`${id}bounce`} gradientUnits="userSpaceOnUse" cx={bounce.at} cy={bounce.at} r={bounce.r}>{stopsOf(highlight.stops, light, strength.bounce)}</RadialGradient>
      </Defs>
      <Path d={head} fill={url("sky")} />
      <Path d={head} fill={url("thickness")} />
      <G clipPath={url("head")}>
        <Path d={head} fill="none" stroke={color} strokeOpacity={strength.line} strokeWidth={edgeWidth} />
        <Path d={head} fill="none" stroke={url("rim")} strokeWidth={edgeWidth} />
      </G>
      <Path d={glint.path} fill="none" stroke={url("glint")} strokeWidth={highlight.width} strokeLinecap="round" />
      <Path d={bounce.path} fill="none" stroke={url("bounce")} strokeWidth={highlight.width} strokeLinecap="round" />
    </Svg>
  );
}
