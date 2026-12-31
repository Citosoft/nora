import { useId } from "react";
import { BOT_BODY_COVER, BOT_BODY_TRANSFORM, botBodyPaint } from "@shared/bots/avatar/body";
import type { BotGradientStop } from "@shared/types/bots/avatar.types";
import type { BotBodyProps } from "@/components/app/types/botAvatar.types";

/**
 * A bot's body as a soft 3D shape. The colour is painted through the outline rather than onto it, so when
 * a shape spins, CSS can turn `.bot-avatar-light` back and the light stays at the top left.
 */
export function BotBody({ geometry, palette }: BotBodyProps) {
  const id = useId();
  const { gradientTransform, fill, rim, shine } = botBodyPaint(geometry, palette);
  const { strokeWidth, stops: rimStops, ...rimLine } = rim;
  const { stops: shineStops, ...shineShape } = shine;
  const mapped = { gradientUnits: "userSpaceOnUse", gradientTransform } as const;
  return <g className="bot-avatar-body">
    <defs>
      <radialGradient id={`${id}-fill`} cx={fill.cx} cy={fill.cy} r={fill.r} {...mapped}><Stops stops={fill.stops} /></radialGradient>
      <linearGradient id={`${id}-rim`} {...rimLine} {...mapped}><Stops stops={rimStops} /></linearGradient>
      <radialGradient id={`${id}-shine`}><Stops stops={shineStops} /></radialGradient>
      <clipPath id={`${id}-clip`}><path d={geometry.path} /></clipPath>
    </defs>
    <g transform={BOT_BODY_TRANSFORM}>
      <g clipPath={`url(#${id}-clip)`}>
        <g className="bot-avatar-light">
          <circle {...BOT_BODY_COVER} fill={`url(#${id}-fill)`} />
          <ellipse {...shineShape} fill={`url(#${id}-shine)`} />
        </g>
        <path className="bot-avatar-rim" d={geometry.path} fill="none" stroke={`url(#${id}-rim)`} strokeWidth={strokeWidth} />
      </g>
    </g>
  </g>;
}

function Stops({ stops }: { stops: readonly BotGradientStop[] }) {
  return stops.map((stop) => <stop key={stop.offset} offset={stop.offset} stopColor={stop.color} stopOpacity={stop.opacity} />);
}
