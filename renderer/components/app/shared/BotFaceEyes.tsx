import type { BotFaceEyesProps } from "@/components/app/types/botAvatar.types";

/** A face's eyes; open eyes split gaze (position) and eyes (blink/squint) for layered CSS motion. */
export function BotFaceEyes({ eyes, ink, glint }: BotFaceEyesProps) {
  if (eyes.kind === "line") {
    return <g fill="none" stroke={ink} strokeWidth={4.5} strokeLinecap="round">
      {eyes.paths.map((d) => <path key={d} d={d} />)}
    </g>;
  }
  return <g className="bot-avatar-gaze">
    <g className="bot-avatar-eyes" fill={ink}>
      {eyes.eyes.map((eye, index) => <g key={index}>
        {eye.shape.kind === "circle"
          ? <circle cx={eye.shape.cx} cy={eye.shape.cy} r={eye.shape.r} />
          : <rect x={eye.shape.x} y={eye.shape.y} width={eye.shape.width} height={eye.shape.height} rx={eye.shape.rx} />}
        <circle {...eye.glint} fill={glint} fillOpacity={0.9} />
      </g>)}
    </g>
  </g>;
}
