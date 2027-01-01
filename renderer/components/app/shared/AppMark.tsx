import { useId } from "react";
import { NORA_GLASS, NORA_MARK } from "@shared/brand/noraMark";
import { cn } from "@/lib/utils";

function stopsOf(stops: readonly (readonly [number, number])[], color: string) {
  return stops.map(([offset, opacity]) => <stop key={offset} offset={offset} stopColor={color} stopOpacity={opacity} />);
}

/**
 * Nora's mark in clear glass, for prominent places and Nora's own avatar. Its face follows the theme, and the
 * `--glass-*` strengths in `styles.css` relight it for dark themes. Below about 24px the glass blurs away: use `NoraGlyph`.
 */
export function AppMark({ className }: { className?: string }) {
  const id = useId();
  const { size, head, eyes, bridge } = NORA_MARK;
  const { sky, thickness, rim, edgeWidth, glint, bounce, highlight } = NORA_GLASS;
  const url = (name: string) => `url(#${id}${name})`;
  return (
    <svg viewBox={`0 0 ${size} ${size}`} fill="none" strokeLinecap="round" aria-hidden="true" focusable="false"
      className={cn("nora-glass size-8 shrink-0 text-foreground", className)}>
      <defs>
        <clipPath id={`${id}head`}><path d={head} /></clipPath>
        <linearGradient id={`${id}sky`} x1={sky.x1} y1={sky.y1} x2={sky.x2} y2={sky.y2}>{stopsOf(sky.stops, "#fff")}</linearGradient>
        <linearGradient id={`${id}rim`} x1={rim.x1} y1={rim.y1} x2={rim.x2} y2={rim.y2}>{stopsOf(rim.stops, "#fff")}</linearGradient>
        <radialGradient id={`${id}thickness`} r={thickness.r}>{stopsOf(thickness.stops, "currentColor")}</radialGradient>
        <radialGradient id={`${id}glint`} gradientUnits="userSpaceOnUse" cx={glint.at} cy={glint.at} r={glint.r}>{stopsOf(highlight.stops, "#fff")}</radialGradient>
        <radialGradient id={`${id}bounce`} gradientUnits="userSpaceOnUse" cx={bounce.at} cy={bounce.at} r={bounce.r}>{stopsOf(highlight.stops, "#fff")}</radialGradient>
      </defs>
      <path d={head} fill={url("sky")} style={{ fillOpacity: "var(--glass-sky)" }} />
      <path d={head} fill={url("thickness")} />
      <g clipPath={url("head")} strokeWidth={edgeWidth}>
        <path d={head} stroke="currentColor" style={{ strokeOpacity: "var(--glass-line)" }} />
        <path d={head} stroke={url("rim")} style={{ strokeOpacity: "var(--glass-rim)" }} />
      </g>
      <g strokeWidth={highlight.width}>
        <path d={glint.path} stroke={url("glint")} />
        <path d={bounce.path} stroke={url("bounce")} style={{ strokeOpacity: "var(--glass-bounce)" }} />
      </g>
      <g stroke="currentColor">
        <path d={bridge.path} strokeWidth={bridge.width} strokeOpacity={bridge.opacity} />
        <path d={eyes.path} strokeWidth={eyes.width} />
      </g>
    </svg>
  );
}
