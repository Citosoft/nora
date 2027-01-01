import type { ReactNode } from "react";

export interface BrandTileProps {
  /** Edge length in points. */
  size: number;
  /** The gradient's colours from top to bottom. */
  stops: readonly { offset: number; color: string }[];
  /** Grows in when it first appears. Remount it with a new `key` to play that again. */
  enter?: boolean;
  /** What sits on the tile, drawn in the mark's own units. */
  children: ReactNode;
}
