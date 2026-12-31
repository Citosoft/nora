import { useId } from "react";
import { BOT_BODY_TRANSFORM, botBodyPaint, botFaceTransform } from "@shared/bots/avatar/body";
import { botFaceEyes } from "@shared/bots/avatar/face";
import { BOT_AVATAR_SURFACES } from "@shared/bots/avatar/palettes";
import { botFaceStyle, resolveBotAvatar } from "@shared/bots/avatar/resolve";
import { botShapeGeometry } from "@shared/bots/avatar/shapes";
import type { BotAvatar as BotAvatarSettings } from "@shared/types/bots/bots.types";
import type { BotGradientStop } from "@shared/types/bots/avatar.types";

/** A bot's face, still and decorative, drawn from the same shapes, light and eyes as the desktop's. The bot's name is beside it. */
export function BotAvatar({ avatar }: { readonly avatar: BotAvatarSettings }) {
  const id = useId();
  const resolved = resolveBotAvatar(avatar);
  const geometry = botShapeGeometry(resolved.shape);
  const { gradientTransform, fill, rim, shine } = botBodyPaint(geometry, resolved.palette);
  const { strokeWidth, stops: rimStops, ...rimLine } = rim;
  const { stops: shineStops, ...shineShape } = shine;
  const mapped = { gradientUnits: "userSpaceOnUse", gradientTransform } as const;
  const eyes = botFaceEyes(botFaceStyle(resolved), "idle");
  const { ink } = BOT_AVATAR_SURFACES[resolved.palette];
  return (
    <svg className="bot-avatar" viewBox="0 0 100 100" width={20} height={20} aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id={`${id}-fill`} cx={fill.cx} cy={fill.cy} r={fill.r} {...mapped}><Stops stops={fill.stops} /></radialGradient>
        <linearGradient id={`${id}-rim`} {...rimLine} {...mapped}><Stops stops={rimStops} /></linearGradient>
        <radialGradient id={`${id}-shine`}><Stops stops={shineStops} /></radialGradient>
        <clipPath id={`${id}-clip`}><path d={geometry.path} /></clipPath>
      </defs>
      <g transform={BOT_BODY_TRANSFORM}>
        <path d={geometry.path} fill={`url(#${id}-fill)`} />
        <g clipPath={`url(#${id}-clip)`}>
          <ellipse {...shineShape} fill={`url(#${id}-shine)`} />
          <path d={geometry.path} fill="none" stroke={`url(#${id}-rim)`} strokeWidth={strokeWidth} />
        </g>
      </g>
      <g transform={botFaceTransform(geometry)}>
        {eyes.kind === "line"
          ? <g fill="none" stroke={ink} strokeWidth={4.5} strokeLinecap="round">{eyes.paths.map((path) => <path key={path} d={path} />)}</g>
          : eyes.eyes.map(({ shape, glint }, index) => <g key={index} fill={ink}>
              {shape.kind === "circle"
                ? <circle cx={shape.cx} cy={shape.cy} r={shape.r} />
                : <rect x={shape.x} y={shape.y} width={shape.width} height={shape.height} rx={shape.rx} />}
              <circle {...glint} fill="white" fillOpacity={0.9} />
            </g>)}
      </g>
    </svg>
  );
}

function Stops({ stops }: { readonly stops: readonly BotGradientStop[] }) {
  return stops.map((stop) => <stop key={stop.offset} offset={stop.offset} stopColor={stop.color} stopOpacity={stop.opacity} />);
}
