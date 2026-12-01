import type { FloatingPanelToolbarProps } from "@/components/app/types/floatingToolbar.types";
import { cn } from "@/lib/utils";

/**
 * Top-right floating glass toolbar shared by full-bleed surfaces (file viewer, manual terminal),
 * inset past the vertical scrollbar so the surface runs edge-to-edge without a full-width header row.
 */
export function FloatingPanelToolbar({
  ariaLabel,
  positionClassName = "top-3",
  dataClearance,
  children
}: FloatingPanelToolbarProps) {
  return (
    <div
      data-clearance={dataClearance}
      className={cn(
        "pointer-events-none absolute right-5 z-20 flex max-w-[calc(100%-2.5rem)] justify-end",
        positionClassName
      )}
    >
      <div
        role="toolbar"
        aria-label={ariaLabel}
        className="pointer-events-auto flex min-w-0 items-center gap-1 rounded-lg border border-border/60 bg-popover/85 p-1 text-popover-foreground shadow-lg backdrop-blur-md"
      >
        {children}
      </div>
    </div>
  );
}
