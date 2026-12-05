import { getUiFontFamily } from "@/components/app/logic/appUiFonts";
import type { AccentColor, ResolvedTheme, ThemeMode, UiFontId } from "@/components/app/types";
import type { AppThemeSelection } from "@/components/app/types/appTheme.types";
import { computeGlassSurfaceTokens } from "@shared/appearance/glassIntensity";
import type { FixedAccentColor } from "@shared/types/appearance/accentColor.types";

const ACCENT_PALETTES: Record<FixedAccentColor, Record<ResolvedTheme, {
  primary: string;
  primaryForeground: string;
  accent: string;
  accentForeground: string;
  ring: string;
  buttonDefaultBg: string;
  buttonDefaultBorder: string;
  buttonDefaultHover: string;
  bodyGradientA: string;
  bodyGradientB: string;
}>> = {
  silver: {
    light: {
      primary: "220 9% 46%",
      primaryForeground: "0 0% 100%",
      accent: "220 10% 93%",
      accentForeground: "220 28% 14%",
      ring: "220 9% 46%",
      buttonDefaultBg: "220 10% 91%",
      buttonDefaultBorder: "220 9% 76%",
      buttonDefaultHover: "220 10% 87%",
      bodyGradientA: "rgba(148, 163, 184, 0.14)",
      bodyGradientB: "rgba(71, 85, 105, 0.08)"
    },
    dark: {
      primary: "220 11% 74%",
      primaryForeground: "220 35% 11%",
      accent: "220 14% 10%",
      accentForeground: "210 20% 94%",
      ring: "220 11% 74%",
      buttonDefaultBg: "220 16% 12%",
      buttonDefaultBorder: "220 12% 23%",
      buttonDefaultHover: "220 17% 16%",
      bodyGradientA: "rgba(148, 163, 184, 0.06)",
      bodyGradientB: "rgba(255, 255, 255, 0.015)"
    }
  },
  green: {
    light: {
      primary: "161 67% 37%",
      primaryForeground: "0 0% 100%",
      accent: "168 35% 92%",
      accentForeground: "220 28% 14%",
      ring: "161 67% 37%",
      buttonDefaultBg: "161 55% 92%",
      buttonDefaultBorder: "161 40% 78%",
      buttonDefaultHover: "161 50% 88%",
      bodyGradientA: "rgba(58, 174, 131, 0.14)",
      bodyGradientB: "rgba(88, 137, 244, 0.1)"
    },
    dark: {
      primary: "153 74% 64%",
      primaryForeground: "150 40% 8%",
      accent: "0 0% 10%",
      accentForeground: "210 20% 94%",
      ring: "153 74% 64%",
      buttonDefaultBg: "153 28% 12%",
      buttonDefaultBorder: "153 42% 23%",
      buttonDefaultHover: "153 30% 16%",
      bodyGradientA: "rgba(98, 227, 168, 0.06)",
      bodyGradientB: "rgba(255, 255, 255, 0.015)"
    }
  },
  blue: {
    light: {
      primary: "213 79% 47%",
      primaryForeground: "0 0% 100%",
      accent: "214 80% 94%",
      accentForeground: "220 28% 14%",
      ring: "213 79% 47%",
      buttonDefaultBg: "214 85% 92%",
      buttonDefaultBorder: "214 67% 77%",
      buttonDefaultHover: "214 80% 88%",
      bodyGradientA: "rgba(55, 122, 233, 0.14)",
      bodyGradientB: "rgba(62, 175, 143, 0.08)"
    },
    dark: {
      primary: "211 96% 68%",
      primaryForeground: "221 47% 12%",
      accent: "218 34% 10%",
      accentForeground: "210 20% 94%",
      ring: "211 96% 68%",
      buttonDefaultBg: "217 41% 12%",
      buttonDefaultBorder: "214 59% 23%",
      buttonDefaultHover: "217 41% 16%",
      bodyGradientA: "rgba(93, 160, 255, 0.06)",
      bodyGradientB: "rgba(255, 255, 255, 0.015)"
    }
  },
  amber: {
    light: {
      primary: "32 95% 45%",
      primaryForeground: "24 35% 12%",
      accent: "40 92% 92%",
      accentForeground: "24 35% 12%",
      ring: "32 95% 45%",
      buttonDefaultBg: "41 90% 90%",
      buttonDefaultBorder: "38 72% 73%",
      buttonDefaultHover: "40 88% 86%",
      bodyGradientA: "rgba(235, 163, 51, 0.14)",
      bodyGradientB: "rgba(194, 95, 43, 0.08)"
    },
    dark: {
      primary: "38 96% 64%",
      primaryForeground: "28 58% 10%",
      accent: "32 18% 10%",
      accentForeground: "42 50% 92%",
      ring: "38 96% 64%",
      buttonDefaultBg: "33 37% 12%",
      buttonDefaultBorder: "34 56% 23%",
      buttonDefaultHover: "33 39% 16%",
      bodyGradientA: "rgba(255, 191, 82, 0.06)",
      bodyGradientB: "rgba(255, 255, 255, 0.015)"
    }
  },
  rose: {
    light: {
      primary: "346 78% 47%",
      primaryForeground: "0 0% 100%",
      accent: "343 78% 94%",
      accentForeground: "220 28% 14%",
      ring: "346 78% 47%",
      buttonDefaultBg: "343 74% 92%",
      buttonDefaultBorder: "344 55% 79%",
      buttonDefaultHover: "343 72% 88%",
      bodyGradientA: "rgba(225, 74, 109, 0.14)",
      bodyGradientB: "rgba(238, 162, 94, 0.08)"
    },
    dark: {
      primary: "343 82% 69%",
      primaryForeground: "345 45% 11%",
      accent: "340 20% 10%",
      accentForeground: "210 20% 94%",
      ring: "343 82% 69%",
      buttonDefaultBg: "340 29% 12%",
      buttonDefaultBorder: "341 43% 23%",
      buttonDefaultHover: "340 31% 16%",
      bodyGradientA: "rgba(247, 115, 148, 0.06)",
      bodyGradientB: "rgba(255, 255, 255, 0.015)"
    }
  },
  violet: {
    light: {
      primary: "262 73% 54%",
      primaryForeground: "0 0% 100%",
      accent: "263 68% 94%",
      accentForeground: "220 28% 14%",
      ring: "262 73% 54%",
      buttonDefaultBg: "264 75% 92%",
      buttonDefaultBorder: "263 56% 80%",
      buttonDefaultHover: "264 72% 88%",
      bodyGradientA: "rgba(123, 92, 245, 0.14)",
      bodyGradientB: "rgba(77, 155, 245, 0.08)"
    },
    dark: {
      primary: "263 92% 74%",
      primaryForeground: "258 49% 12%",
      accent: "257 22% 10%",
      accentForeground: "210 20% 94%",
      ring: "263 92% 74%",
      buttonDefaultBg: "258 30% 12%",
      buttonDefaultBorder: "260 43% 23%",
      buttonDefaultHover: "258 32% 16%",
      bodyGradientA: "rgba(167, 139, 250, 0.06)",
      bodyGradientB: "rgba(255, 255, 255, 0.015)"
    }
  }
};

export function getSystemTheme(): ResolvedTheme {
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

const ACCENT_PROPERTIES = [
  "--primary",
  "--primary-foreground",
  "--accent",
  "--accent-foreground",
  "--ring",
  "--button-default-bg",
  "--button-default-border",
  "--button-default-hover",
  "--body-gradient-a",
  "--body-gradient-b"
] as const;

/** A fixed accent overrides the theme's accent inline; "theme" clears the overrides so the theme's own CSS applies. */
export function applyAccentColor(accentColor: AccentColor, resolvedTheme: ResolvedTheme): void {
  const root = document.documentElement;
  root.dataset.accent = accentColor;
  if (accentColor === "theme") {
    for (const property of ACCENT_PROPERTIES) root.style.removeProperty(property);
    return;
  }
  const palette = ACCENT_PALETTES[accentColor][resolvedTheme];
  const bodyGradientA = resolvedTheme === "light" ? "transparent" : palette.bodyGradientA;
  const bodyGradientB = resolvedTheme === "light" ? "transparent" : palette.bodyGradientB;
  root.style.setProperty("--primary", palette.primary);
  root.style.setProperty("--primary-foreground", palette.primaryForeground);
  root.style.setProperty("--accent", palette.accent);
  root.style.setProperty("--accent-foreground", palette.accentForeground);
  root.style.setProperty("--ring", palette.ring);
  root.style.setProperty("--button-default-bg", palette.buttonDefaultBg);
  root.style.setProperty("--button-default-border", palette.buttonDefaultBorder);
  root.style.setProperty("--button-default-hover", palette.buttonDefaultHover);
  root.style.setProperty("--body-gradient-a", bodyGradientA);
  root.style.setProperty("--body-gradient-b", bodyGradientB);
}

export function applyUiFont(uiFontId: UiFontId): void {
  document.documentElement.style.setProperty("--app-ui-font", getUiFontFamily(uiFontId));
}

/** Theme palettes live in styles.css, keyed by `data-color-theme` and `data-theme` on <html>. */
export function applyTheme({ themeMode, colorTheme, accentColor }: AppThemeSelection): ResolvedTheme {
  const resolved = themeMode === "system" ? getSystemTheme() : themeMode;
  const root = document.documentElement;
  root.dataset.theme = resolved;
  root.dataset.colorTheme = colorTheme;
  root.style.colorScheme = resolved;
  root.classList.toggle("dark", resolved === "dark");
  applyAccentColor(accentColor, resolved);
  return resolved;
}

const GLASS_CSS_PROPERTIES = [
  "--glass-chrome-alpha",
  "--glass-shell-alpha",
  "--glass-canvas-alpha",
  "--glass-card-alpha",
  "--glass-popover-alpha",
  "--glass-muted-alpha",
  "--glass-control-alpha",
  "--glass-divider-alpha",
  "--glass-highlight-alpha",
  "--glass-scrim-alpha",
  "--glass-blur",
  "--glass-popover-blur",
  "--glass-control-blur",
  "--glass-saturate"
] as const;

export function applyGlassIntensity(intensity: number, resolvedTheme: ResolvedTheme): void {
  const root = document.documentElement;
  const tokens = computeGlassSurfaceTokens(intensity, resolvedTheme);
  if (!tokens.enabled) {
    delete root.dataset.glass;
    for (const property of GLASS_CSS_PROPERTIES) root.style.removeProperty(property);
    return;
  }
  root.dataset.glass = "true";
  root.style.setProperty("--glass-chrome-alpha", String(tokens.chromeAlpha));
  root.style.setProperty("--glass-shell-alpha", String(tokens.shellAlpha));
  root.style.setProperty("--glass-canvas-alpha", String(tokens.canvasAlpha));
  root.style.setProperty("--glass-card-alpha", String(tokens.cardAlpha));
  root.style.setProperty("--glass-popover-alpha", String(tokens.popoverAlpha));
  root.style.setProperty("--glass-muted-alpha", String(tokens.mutedAlpha));
  root.style.setProperty("--glass-control-alpha", String(tokens.controlAlpha));
  root.style.setProperty("--glass-divider-alpha", String(tokens.dividerAlpha));
  root.style.setProperty("--glass-highlight-alpha", String(tokens.highlightAlpha));
  root.style.setProperty("--glass-scrim-alpha", String(tokens.scrimAlpha));
  root.style.setProperty("--glass-blur", `${tokens.blurPx}px`);
  root.style.setProperty("--glass-popover-blur", `${tokens.popoverBlurPx}px`);
  root.style.setProperty("--glass-control-blur", `${tokens.controlBlurPx}px`);
  root.style.setProperty("--glass-saturate", String(tokens.saturate));
}

export function resolveThemeMode(mode: ThemeMode, currentResolvedTheme: ResolvedTheme): ResolvedTheme {
  return mode === "system" ? currentResolvedTheme : mode;
}
