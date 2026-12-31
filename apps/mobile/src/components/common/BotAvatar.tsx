import { memo, useId, useMemo } from "react";
import { Animated } from "react-native";
import Svg, { Circle, ClipPath, Defs, Ellipse, G, LinearGradient, Path, RadialGradient, Rect, Stop } from "react-native-svg";
import { BOT_BODY_TRANSFORM, BOT_RING, botBodyPaint, botFaceTransform } from "@shared/bots/avatar/body";
import { botFaceEyes } from "@shared/bots/avatar/face";
import { BOT_AVATAR_SURFACES } from "@shared/bots/avatar/palettes";
import { botFaceStyle, resolveBotAvatar } from "@shared/bots/avatar/resolve";
import { botShapeGeometry } from "@shared/bots/avatar/shapes";
import type { BotFaceEyes, BotGradientStop } from "@shared/types/bots/avatar.types";
import type { BotAvatarProps } from "@/types/bot.types";
import { useRocking } from "@/hooks/useRocking";
import { useTheme } from "@/hooks/useTheme";

/** A bot's face, drawn from the same shapes, light and eyes as on the desktop. It rocks while working and has a ring while it waits for you. */
export const BotAvatar = memo(function BotAvatar({ avatar, name, size = 24, state = "idle" }: BotAvatarProps) {
  const { colors } = useTheme();
  const id = useId();
  const resolved = useMemo(() => resolveBotAvatar(avatar), [avatar]);
  const geometry = botShapeGeometry(resolved.shape);
  const { gradientTransform, fill, rim, shine } = useMemo(() => botBodyPaint(geometry, resolved.palette), [geometry, resolved.palette]);
  const mapped = { gradientUnits: "userSpaceOnUse", gradientTransform } as const;
  return (
    <Animated.View accessibilityLabel={`${name}'s avatar`} accessibilityRole="image" style={[{ width: size, height: size }, useRocking(state === "working")]}>
      <Svg viewBox="0 0 100 100" width={size} height={size}>
        <Defs>
          <RadialGradient id={`${id}-fill`} cx={fill.cx} cy={fill.cy} r={fill.r} {...mapped}>{gradientStops(fill.stops)}</RadialGradient>
          <LinearGradient id={`${id}-rim`} x1={rim.x1} y1={rim.y1} x2={rim.x2} y2={rim.y2} {...mapped}>{gradientStops(rim.stops)}</LinearGradient>
          <RadialGradient id={`${id}-shine`} cx="50%" cy="50%" r="50%">{gradientStops(shine.stops)}</RadialGradient>
          <ClipPath id={`${id}-clip`}><Path d={geometry.path} /></ClipPath>
        </Defs>
        {state === "waiting" ? <Path d={geometry.path} fill="none" stroke={colors.tones.attention.solid} {...BOT_RING} /> : null}
        <G transform={BOT_BODY_TRANSFORM}>
          <Path d={geometry.path} fill={`url(#${id}-fill)`} />
          <G clipPath={`url(#${id}-clip)`}>
            <Ellipse cx={shine.cx} cy={shine.cy} rx={shine.rx} ry={shine.ry} transform={shine.transform} fill={`url(#${id}-shine)`} />
            <Path d={geometry.path} fill="none" stroke={`url(#${id}-rim)`} strokeWidth={rim.strokeWidth} />
          </G>
        </G>
        <G transform={botFaceTransform(geometry)}>
          <Eyes eyes={botFaceEyes(botFaceStyle(resolved), state)} ink={BOT_AVATAR_SURFACES[resolved.palette].ink} />
        </G>
      </Svg>
    </Animated.View>
  );
});

/** A plain function, not a component: gradients read their stops straight from their children. */
const gradientStops = (stops: readonly BotGradientStop[]) => stops.map((stop) => <Stop key={stop.offset} offset={stop.offset} stopColor={stop.color} stopOpacity={stop.opacity} />);

function Eyes({ eyes, ink }: { eyes: BotFaceEyes; ink: string }) {
  if (eyes.kind === "line") return <>{eyes.paths.map((path) => <Path key={path} d={path} fill="none" stroke={ink} strokeWidth={4.5} strokeLinecap="round" />)}</>;
  return <>{eyes.eyes.map(({ shape, glint }, index) => <G key={index}>
    {shape.kind === "circle" ? <Circle cx={shape.cx} cy={shape.cy} r={shape.r} fill={ink} />
      : <Rect x={shape.x} y={shape.y} width={shape.width} height={shape.height} rx={shape.rx} fill={ink} />}
    <Circle cx={glint.cx} cy={glint.cy} r={glint.r} fill="#FFFFFF" fillOpacity={0.9} />
  </G>)}</>;
}
