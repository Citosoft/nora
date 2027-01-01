import type { ColorScheme } from "./theme.types";

export interface NoraMarkProps {
  /** Edge length in points. */
  size: number;
  /** Blinks every few seconds; for places where the mark is the artwork rather than a small label. */
  blink?: boolean;
  /** Grows in when it first appears. Remount it with a new `key` to play that again. */
  enter?: boolean;
}

/** Gradient stops as [offset, opacity]. */
export type GlassStops = readonly (readonly [number, number])[];

export interface GlassHeadProps {
  /** Edge length in points. */
  size: number;
  color: string;
  scheme: ColorScheme;
}
