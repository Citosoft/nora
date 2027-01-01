/**
 * Nora's mark: a soft rounded head whose two eyes are joined by a lighter curve, so the face reads as an N.
 * The single source for the desktop, mobile and org apps and for every generated icon; withnora.run keeps the
 * same geometry in `src/lib/nora-mark.ts`. Measured in a 100-unit square that the head fills.
 *
 * The icon scripts import this file straight into Node, so keep it to syntax Node can strip.
 */
export const NORA_MARK = Object.freeze({
  size: 100,
  head: "M50 0C90 0 100 10 100 50S90 100 50 100S0 90 0 50S10 0 50 0Z",
  /** The upright strokes of the N. */
  eyes: Object.freeze({ path: "M32 38.5V58.5M68 38.5V58.5", width: 14.5 }),
  /** The N's diagonal, eased into a curve so it sits on the face like a nose. */
  bridge: Object.freeze({ path: "M32 38.5C52 38.5 48 58.5 68 58.5", width: 9.5, opacity: 0.5 })
});

/** The mark's colours: a sunrise down the head, light falling on its top left, and the face over both. */
export const NORA_MARK_COLORS = Object.freeze({
  face: "#FFFFFF",
  gradient: Object.freeze({
    x1: 35, y1: 0, x2: 60, y2: 100,
    stops: Object.freeze([
      { offset: 0, color: "#4A2BE0" },
      { offset: 0.42, color: "#8A4DF2" },
      { offset: 0.74, color: "#F2688F" },
      { offset: 1, color: "#FFB45C" }
    ])
  }),
  shine: Object.freeze({ cx: 30, cy: 4, r: 66, color: "#C9B8FF", opacity: 0.5 })
});

/** The black-and-white mark, which the macOS app icon uses. */
export const NORA_MONO_COLORS = Object.freeze({ face: "#FFFFFF", top: "#34343A", bottom: "#0B0B0D", edge: "#FFFFFF" });

/** The single-colour glyph draws the head as an outline, shrunk so the stroke (in head units) stays inside the square. */
export const NORA_GLYPH = Object.freeze({ outlineWidth: 10, outlineTransform: "translate(4.55 4.55) scale(.909)" });

/**
 * The glass finish: a clear head whose edge shows its thickness, with light catching two corners. Stops are
 * [offset, opacity]. The face, the thickness and the line take the text colour; everything else is white. `light` and
 * `dark` hold the strength of each part on a background of that kind; the desktop repeats them in `styles.css`
 * (`.nora-glass`), where the theme can switch them. withnora.run draws the same glass in its header.
 */
export const NORA_GLASS = Object.freeze({
  sky: Object.freeze({ x1: 0.3, y1: 0, x2: 0.62, y2: 1, stops: [[0, 1], [0.42, 0.12], [0.6, 0], [1, 0.7]] as const }),
  thickness: Object.freeze({ r: 0.66, stops: [[0.58, 0], [0.78, 0.09], [1, 0.39]] as const }),
  rim: Object.freeze({ x1: 0.12, y1: 0, x2: 0.88, y2: 1, stops: [[0, 0.95], [0.3, 0.1], [0.7, 0.05], [1, 0.8]] as const }),
  /** Drawn centred on the edge and clipped to the head, so only the inner half shows. */
  edgeWidth: 6,
  glint: Object.freeze({ path: "M8.5 46C9 17 17 9 46 8.5", at: 14, r: 34 }),
  bounce: Object.freeze({ path: "M91.5 56C91 83 83 91 56 91.5", at: 86, r: 30 }),
  highlight: Object.freeze({ width: 4, stops: [[0.3, 1], [1, 0]] as const }),
  light: Object.freeze({ sky: 0.7, line: 0.18, rim: 0, bounce: 1 }),
  dark: Object.freeze({ sky: 0.2, line: 0.22, rim: 1, bounce: 0.55 })
});
