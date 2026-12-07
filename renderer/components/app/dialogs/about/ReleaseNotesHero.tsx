import {
  buildReleaseNotesDitherCells,
  DITHER_GRID_COLUMNS,
  DITHER_GRID_ROWS
} from "@/components/app/logic/releaseNotesHeroDither";
import { AppMark } from "@/components/app/shared/AppMark";
import type { ReleaseNotesHeroProps } from "@/components/app/types/releaseNotes.types";
import { Button } from "@/components/ui/button";
import { APP_SHORT_NAME } from "@shared/appMeta";
import { X } from "lucide-react";
import { useId } from "react";

const DITHER_CELLS = buildReleaseNotesDitherCells();
const CELL_SIZE = 10;
const SVG_WIDTH = DITHER_GRID_COLUMNS * CELL_SIZE;
const SVG_HEIGHT = DITHER_GRID_ROWS * CELL_SIZE;

export function ReleaseNotesHero({ version, subtitle, sections, onClose }: ReleaseNotesHeroProps) {
  const id = useId();
  const glowId = `${id}-glow`;
  const accentId = `${id}-accent`;
  const fadeId = `${id}-fade`;

  return (
    <div className="relative shrink-0 overflow-hidden border-b border-border/60 bg-card">
      <svg
        viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
        focusable="false"
        className="pointer-events-none absolute inset-0 h-full w-full select-none"
      >
        <defs>
          <radialGradient id={glowId} cx="0.82" cy="0.22" r="0.62">
            <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity="0.28" />
            <stop offset="55%" stopColor="hsl(var(--primary))" stopOpacity="0.08" />
            <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={accentId} cx="0.18" cy="0.88" r="0.55">
            <stop offset="0%" stopColor="hsl(var(--foreground))" stopOpacity="0.08" />
            <stop offset="100%" stopColor="hsl(var(--foreground))" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={fadeId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="hsl(var(--card))" stopOpacity="0" />
            <stop offset="72%" stopColor="hsl(var(--card))" stopOpacity="0.25" />
            <stop offset="100%" stopColor="hsl(var(--card))" stopOpacity="0.92" />
          </linearGradient>
        </defs>

        <rect width={SVG_WIDTH} height={SVG_HEIGHT} fill={`url(#${glowId})`} />
        <rect width={SVG_WIDTH} height={SVG_HEIGHT} fill={`url(#${accentId})`} />

        <g shapeRendering="crispEdges">
          {DITHER_CELLS.map((cell) => (
            <rect
              key={`${cell.x}-${cell.y}`}
              x={cell.x * CELL_SIZE + 1}
              y={cell.y * CELL_SIZE + 1}
              width={CELL_SIZE - 3}
              height={CELL_SIZE - 3}
              rx={1.5}
              fill={cell.tone === "highlight" ? "hsl(var(--foreground))" : "hsl(var(--primary))"}
              fillOpacity={cell.opacity}
            />
          ))}
        </g>

        <rect width={SVG_WIDTH} height={SVG_HEIGHT} fill={`url(#${fadeId})`} />
      </svg>

      <div className="relative px-6 pb-5 pt-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-border/70 bg-background/75 shadow-sm backdrop-blur-sm">
              <AppMark className="size-6" />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md border border-border/70 bg-background/75 px-2 py-0.5 font-mono text-xs font-medium text-foreground backdrop-blur-sm">
                v{version}
              </span>
              <span className="text-xs font-medium text-muted-foreground">Release notes</span>
            </div>
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="Close dialog"
            className="bg-background/50 backdrop-blur-sm hover:bg-background/80"
          >
            <X className="size-4" />
          </Button>
        </div>

        <div className="mt-4 max-w-lg space-y-1">
          <h2 className="text-xl font-semibold tracking-tight text-foreground">
            What’s new in {APP_SHORT_NAME}
          </h2>
          <p className="text-sm leading-6 text-muted-foreground">
            {subtitle || `Explore the latest changes included in version ${version}.`}
          </p>
        </div>

        {sections.length > 0 ? (
          <div className="mt-3.5 flex flex-wrap items-center gap-2">
            {sections.map((section) => (
              <span
                key={section.title}
                className="inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-background/70 px-2.5 py-0.5 text-xs text-muted-foreground backdrop-blur-sm"
              >
                <span className="font-medium text-foreground">{section.items.length}</span>
                <span>{section.title.toLowerCase()}</span>
              </span>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
