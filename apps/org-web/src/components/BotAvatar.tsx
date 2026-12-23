import type { CSSProperties } from "react";
import { botFaceEyes } from "@shared/bots/avatar/face";
import { BOT_AVATAR_PALETTE_COLORS } from "@shared/bots/avatar/palettes";
import { botFaceStyle, resolveBotAvatar } from "@shared/bots/avatar/resolve";
import { botShapeGeometry } from "@shared/bots/avatar/shapes";
import type { BotAvatar as BotAvatarSettings } from "@shared/types/bots/bots.types";

/** Shapes are 68 units wide and the body fills 84, as on the desktop. */
const BODY_SCALE = 84 / 68;

/** A bot's face, still and decorative, drawn from the same geometry as the desktop's. The bot's name is beside it. */
export function BotAvatar({ avatar }: { readonly avatar: BotAvatarSettings }) {
  const resolved = resolveBotAvatar(avatar);
  const geometry = botShapeGeometry(resolved.shape);
  const colors = BOT_AVATAR_PALETTE_COLORS[resolved.palette];
  const eyes = botFaceEyes(botFaceStyle(resolved), "idle");
  const { faceScale } = geometry;
  const style: CSSProperties = { color: `light-dark(${colors.deep}, ${colors.light})` };
  return (
    <svg className="bot-avatar" viewBox="0 0 100 100" width={20} height={20} aria-hidden="true" focusable="false" style={style}>
      <path d={geometry.path} transform={`translate(50 51) scale(${BODY_SCALE}) translate(-50 -51)`} fill="currentColor" fillOpacity={0.1}
        stroke="currentColor" strokeWidth={5 / BODY_SCALE} strokeLinejoin="round" />
      <g transform={`translate(${50 * (1 - faceScale)} ${50 * (1 - faceScale) + geometry.faceOffsetY * BODY_SCALE}) scale(${faceScale})`}>
        {eyes.kind === "line"
          ? <g fill="none" stroke="currentColor" strokeWidth={4.5} strokeLinecap="round">{eyes.paths.map((path) => <path key={path} d={path} />)}</g>
          : <g fill="currentColor">{eyes.eyes.map((eye, index) => eye.kind === "circle"
              ? <circle key={index} cx={eye.cx} cy={eye.cy} r={eye.r} />
              : <rect key={index} x={eye.x} y={eye.y} width={eye.width} height={eye.height} rx={eye.rx} />)}</g>}
      </g>
    </svg>
  );
}
