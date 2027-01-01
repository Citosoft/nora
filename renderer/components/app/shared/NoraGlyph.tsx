import { NORA_GLYPH, NORA_MARK } from "@shared/brand/noraMark";
import type { NoraGlyphProps } from "@/components/app/types/noraGlyph.types";
import { cn } from "@/lib/utils";

/**
 * Nora's mark as an outline in `currentColor`, so it follows the theme (black on light, white on dark).
 * Use it for in-app branding and wherever the mark is small; the glass `AppMark` is for larger, prominent places.
 */
export function NoraGlyph({ className, animated }: NoraGlyphProps) {
  const { size, head, eyes, bridge } = NORA_MARK;
  return (
    <svg viewBox={`0 0 ${size} ${size}`} fill="none" stroke="currentColor" strokeLinecap="round" aria-hidden="true" focusable="false"
      className={cn("size-5 shrink-0 text-foreground", animated && "nora-thinking", className)}>
      <path d={head} transform={NORA_GLYPH.outlineTransform} strokeWidth={NORA_GLYPH.outlineWidth} />
      <g className="nora-gaze">
        <g className="nora-eyes">
          <path d={bridge.path} strokeWidth={bridge.width} strokeOpacity={bridge.opacity} />
          <path d={eyes.path} strokeWidth={eyes.width} />
        </g>
      </g>
    </svg>
  );
}
