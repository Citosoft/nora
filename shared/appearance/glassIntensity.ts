import type { GlassSurfaceTokens, GlassThemePolarity } from "@shared/types/appearance/glassIntensity.types";

export const MIN_GLASS_INTENSITY = 0;
export const MAX_GLASS_INTENSITY = 100;
export const DEFAULT_GLASS_INTENSITY = 0;

function lerp(start: number, end: number, t: number): number {
  return start + (end - start) * t;
}

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function normalizeGlassIntensity(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return DEFAULT_GLASS_INTENSITY;
  }
  return Math.max(MIN_GLASS_INTENSITY, Math.min(MAX_GLASS_INTENSITY, Math.round(value)));
}

export function describeGlassIntensity(value: number): string {
  const intensity = normalizeGlassIntensity(value);
  if (intensity === 0) return "Off";
  if (intensity <= 25) return "Subtle";
  if (intensity <= 50) return "Frosted";
  if (intensity <= 75) return "Translucent";
  return "Crystal";
}

export function computeGlassSurfaceTokens(value: number, polarity: GlassThemePolarity): GlassSurfaceTokens {
  const intensity = normalizeGlassIntensity(value);
  if (intensity === 0) {
    return {
      enabled: false,
      intensity: 0,
      chromeAlpha: 1,
      shellAlpha: 1,
      canvasAlpha: 1,
      cardAlpha: 1,
      popoverAlpha: 1,
      mutedAlpha: 1,
      controlAlpha: 1,
      dividerAlpha: 0,
      highlightAlpha: 0,
      scrimAlpha: polarity === "dark" ? 0.6 : 0.45,
      blurPx: 0,
      popoverBlurPx: 0,
      controlBlurPx: 0,
      saturate: 1
    };
  }

  const t = intensity / MAX_GLASS_INTENSITY;
  const isLight = polarity === "light";

  return {
    enabled: true,
    intensity,
    chromeAlpha: roundTo(lerp(isLight ? 0.92 : 0.9, isLight ? 0.4 : 0.28, t), 3),
    shellAlpha: roundTo(lerp(isLight ? 0.94 : 0.92, isLight ? 0.48 : 0.36, t), 3),
    canvasAlpha: roundTo(lerp(isLight ? 0.96 : 0.95, isLight ? 0.6 : 0.5, t), 3),
    cardAlpha: roundTo(lerp(isLight ? 0.95 : 0.94, isLight ? 0.62 : 0.48, t), 3),
    popoverAlpha: roundTo(lerp(isLight ? 0.95 : 0.94, isLight ? 0.7 : 0.56, t), 3),
    mutedAlpha: roundTo(lerp(isLight ? 0.93 : 0.92, isLight ? 0.54 : 0.42, t), 3),
    controlAlpha: roundTo(lerp(isLight ? 0.95 : 0.94, isLight ? 0.62 : 0.48, t), 3),
    dividerAlpha: roundTo(lerp(isLight ? 0.075 : 0.06, isLight ? 0.11 : 0.09, t), 3),
    highlightAlpha: roundTo(lerp(isLight ? 0.2 : 0.04, isLight ? 0.7 : 0.16, t), 3),
    scrimAlpha: roundTo(lerp(isLight ? 0.4 : 0.54, isLight ? 0.18 : 0.24, t), 3),
    blurPx: Math.round(lerp(8, 28, t)),
    popoverBlurPx: Math.round(lerp(14, 34, t)),
    controlBlurPx: Math.round(lerp(4, 14, t)),
    saturate: roundTo(lerp(1.1, 1.9, t), 2)
  };
}
