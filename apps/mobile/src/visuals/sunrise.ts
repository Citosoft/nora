import type { SunriseGlow } from "@/types/sunrise.types";

/** The website's grain palette as overlapping lights: violet sky, a coral band, and the sun low down. */
export const sunriseGlows: readonly SunriseGlow[] = Object.freeze([
  { id: "sky", cx: 34, cy: 14, rx: 92, ry: 70, color: { light: "#B8A3FF", dark: "#4320C4" }, opacity: 0.95, drift: 0.07, driftMs: 17_000 },
  { id: "dawn", cx: 74, cy: 58, rx: 88, ry: 46, color: { light: "#FF8BA0", dark: "#FF5A7A" }, opacity: 0.8, drift: -0.1, driftMs: 13_000 },
  { id: "sun", cx: 34, cy: 76, rx: 62, ry: 32, color: { light: "#FFCF7D", dark: "#FF8A4C" }, opacity: 0.85, drift: 0.12, driftMs: 21_000 }
]);

/** Where each light's strength sits from its centre outwards; eased, so no edge shows. */
export const glowFalloff = Object.freeze([[0, 1], [0.35, 0.72], [0.7, 0.2], [1, 0]] as const);
