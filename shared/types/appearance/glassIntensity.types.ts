export type GlassThemePolarity = "light" | "dark";

export interface GlassSurfaceTokens {
  enabled: boolean;
  intensity: number;
  chromeAlpha: number;
  shellAlpha: number;
  canvasAlpha: number;
  cardAlpha: number;
  popoverAlpha: number;
  mutedAlpha: number;
  controlAlpha: number;
  dividerAlpha: number;
  highlightAlpha: number;
  scrimAlpha: number;
  blurPx: number;
  popoverBlurPx: number;
  controlBlurPx: number;
  saturate: number;
}

export interface WindowAppearancePayload {
  glassIntensity: number;
  themeMode: "system" | "light" | "dark";
  resolvedTheme: GlassThemePolarity;
}

export interface WindowAppearanceResult {
  requiresRestart: boolean;
}
