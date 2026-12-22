import { memo, useMemo } from "react";
import { Animated } from "react-native";
import Svg, { Circle, G, Path, Rect } from "react-native-svg";
import { botFaceEyes } from "@shared/bots/avatar/face";
import { botFaceStyle, resolveBotAvatar } from "@shared/bots/avatar/resolve";
import { botShapeGeometry } from "@shared/bots/avatar/shapes";
import type { BotFaceEyes } from "@shared/types/bots/avatar.types";
import type { BotAvatarProps } from "@/types/bot.types";
import { paletteColor } from "@/state/botAppearance";
import { useRocking } from "@/hooks/useRocking";
import { useTheme } from "@/hooks/useTheme";

/** The same proportions as the desktop's avatar: shapes are 68 units wide, drawn at 84, with the "needs you" ring just outside. */
const bodyScale = 84 / 68;
const ringScale = bodyScale * 1.13;
const aboutCentre = (scale: number): string => `translate(50 51) scale(${scale}) translate(-50 -51)`;

/** A bot's face, drawn from the same shapes, colours and eyes as on the desktop. It rocks while working and has a ring while it waits for you. */
export const BotAvatar = memo(function BotAvatar({ avatar, name, size = 24, state = "idle", solid = false }: BotAvatarProps) {
  const { colors, scheme } = useTheme();
  const resolved = useMemo(() => resolveBotAvatar(avatar), [avatar]);
  const geometry = botShapeGeometry(resolved.shape);
  const color = paletteColor(resolved.palette, scheme);
  const { faceScale } = geometry;
  const inset = 50 * (1 - faceScale);
  return (
    <Animated.View accessibilityLabel={`${name}'s avatar`} accessibilityRole="image" style={[{ width: size, height: size }, useRocking(state === "working")]}>
      <Svg viewBox="0 0 100 100" width={size} height={size}>
        {state === "waiting" ? <Path d={geometry.path} transform={aboutCentre(ringScale)} fill="none" stroke={colors.tones.attention.solid} strokeWidth={3 / ringScale} /> : null}
        <Path d={geometry.path} transform={aboutCentre(bodyScale)} fill={color} fillOpacity={solid ? 1 : 0.12} stroke={color} strokeWidth={5 / bodyScale} strokeLinejoin="round" />
        <G transform={`translate(${inset} ${inset + geometry.faceOffsetY * bodyScale}) scale(${faceScale})`}>
          <Eyes eyes={botFaceEyes(botFaceStyle(resolved), state)} color={solid ? colors.background : color} />
        </G>
      </Svg>
    </Animated.View>
  );
});

function Eyes({ eyes, color }: { eyes: BotFaceEyes; color: string }) {
  if (eyes.kind === "line") return <>{eyes.paths.map((path) => <Path key={path} d={path} fill="none" stroke={color} strokeWidth={4.5} strokeLinecap="round" />)}</>;
  return <>{eyes.eyes.map((eye, index) => eye.kind === "circle" ? <Circle key={index} cx={eye.cx} cy={eye.cy} r={eye.r} fill={color} />
    : <Rect key={index} x={eye.x} y={eye.y} width={eye.width} height={eye.height} rx={eye.rx} fill={color} />)}</>;
}
