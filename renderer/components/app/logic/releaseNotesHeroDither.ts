import type { DitherCell } from "@/components/app/types/releaseNotes.types";

const BAYER_4X4: readonly (readonly number[])[] = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5]
];

export const DITHER_GRID_COLUMNS = 68;
export const DITHER_GRID_ROWS = 22;

/**
 * Generates an ordered 4x4 Bayer dithered wave-and-horizon field for the release notes hero SVG.
 * Deterministic and pure so the artwork renders identically across frames and themes.
 */
export function buildReleaseNotesDitherCells(): DitherCell[] {
  const cells: DitherCell[] = [];

  for (let row = 0; row < DITHER_GRID_ROWS; row += 1) {
    const ny = row / (DITHER_GRID_ROWS - 1);
    for (let col = 0; col < DITHER_GRID_COLUMNS; col += 1) {
      const nx = col / (DITHER_GRID_COLUMNS - 1);

      // Rising horizon wave concentrated toward the right side so left-aligned hero text stays legible.
      const wave = 0.56 + 0.16 * Math.sin(nx * Math.PI * 2.2 - 0.6) + 0.08 * Math.cos(nx * Math.PI * 4.5 + 0.4);
      const distFromWave = Math.abs(ny - wave);
      const ridgeGlow = Math.exp(-(distFromWave * distFromWave) / 0.045);

      // Soft radial bloom in the upper-right quadrant.
      const dx = (nx - 0.82) * 1.15;
      const dy = (ny - 0.28) * 1.35;
      const orbGlow = Math.exp(-(dx * dx + dy * dy) / 0.18);

      // Gentle horizontal bias (stronger on the right) and vertical fade toward the bottom edge.
      const horizontalWeight = 0.28 + 0.72 * Math.pow(nx, 1.15);
      const bottomFade = Math.min(1, (1 - ny) * 1.45);
      const luminance = Math.min(1, (ridgeGlow * 0.72 + orbGlow * 0.88) * horizontalWeight * bottomFade);

      const threshold = (BAYER_4X4[row % 4][col % 4] + 0.5) / 16;
      if (luminance <= threshold) {
        continue;
      }

      const isHighlight = orbGlow > 0.52 && (row + col) % 3 === 0;
      const opacity = Number(Math.min(0.85, 0.22 + luminance * 0.65).toFixed(2));
      cells.push({
        x: col,
        y: row,
        tone: isHighlight ? "highlight" : "primary",
        opacity
      });
    }
  }

  return cells;
}
