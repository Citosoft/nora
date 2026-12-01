import type { AppMonacoBaseTheme, AppPaletteReader } from "@/components/app/types/appMonacoTheme.types";
import type { editor } from "monaco-editor";

/** The Monaco theme built from the app's active color theme and accent; redefined whenever either changes. */
export const APP_MONACO_THEME = "nora-app";

const HSL_TRIPLET = /^\s*(-?[\d.]+)(?:deg)?[\s,]+([\d.]+)%[\s,]+([\d.]+)%\s*$/;

/** Converts a Tailwind-style HSL triplet (`"220 28% 14%"`) to `#rrggbb`, or `#rrggbbaa` when `alpha` is below 1. */
export function hslTripletToHex(value: string, alpha = 1): string | null {
  const match = HSL_TRIPLET.exec(value);
  if (!match) return null;
  const hue = ((Number(match[1]) % 360) + 360) % 360;
  const saturation = Number(match[2]) / 100;
  const lightness = Number(match[3]) / 100;
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
  const channel = (offset: number) => {
    const k = (offset + hue / 30) % 12;
    return lightness - chroma / 2 * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  const hex = (unit: number) => Math.round(Math.min(1, Math.max(0, unit)) * 255).toString(16).padStart(2, "0");
  return `#${hex(channel(0))}${hex(channel(8))}${hex(channel(4))}${alpha < 1 ? hex(alpha) : ""}`;
}

/**
 * Editor chrome colours from the app palette, so the editor matches the selected color theme and accent.
 * Syntax colours stay with Monaco's light or dark base theme.
 */
export function buildAppMonacoThemeData(readPalette: AppPaletteReader, base: AppMonacoBaseTheme): editor.IStandaloneThemeData {
  const colors: editor.IColors = {};
  const set = (key: string, cssVariable: string, alpha = 1) => {
    const color = hslTripletToHex(readPalette(cssVariable), alpha);
    if (color) colors[key] = color;
  };
  set("editor.background", "--card");
  set("editor.foreground", "--foreground");
  set("editorGutter.background", "--card");
  set("editorLineNumber.foreground", "--muted-foreground", 0.6);
  set("editorLineNumber.activeForeground", "--foreground");
  set("editorCursor.foreground", "--primary");
  set("editor.selectionBackground", "--primary", 0.3);
  set("editor.inactiveSelectionBackground", "--primary", 0.15);
  set("editor.selectionHighlightBackground", "--primary", 0.15);
  set("editor.wordHighlightBackground", "--primary", 0.12);
  set("editor.findMatchBackground", "--primary", 0.4);
  set("editor.findMatchHighlightBackground", "--primary", 0.2);
  set("editor.lineHighlightBackground", "--muted");
  set("editorLink.activeForeground", "--primary");
  set("editorIndentGuide.background1", "--border");
  set("editorIndentGuide.activeBackground1", "--muted-foreground", 0.5);
  set("editorWhitespace.foreground", "--border");
  set("editorBracketMatch.background", "--primary", 0.15);
  set("editorBracketMatch.border", "--primary", 0.5);
  set("focusBorder", "--ring");
  set("editorWidget.background", "--popover");
  set("editorWidget.foreground", "--popover-foreground");
  set("editorWidget.border", "--border");
  set("editorSuggestWidget.background", "--popover");
  set("editorSuggestWidget.border", "--border");
  set("editorSuggestWidget.selectedBackground", "--primary", 0.2);
  set("editorHoverWidget.background", "--popover");
  set("editorHoverWidget.border", "--border");
  set("input.background", "--background");
  set("input.border", "--border");
  set("list.hoverBackground", "--muted");
  set("list.activeSelectionBackground", "--primary", 0.2);
  set("menu.background", "--popover");
  set("menu.foreground", "--popover-foreground");
  set("menu.selectionBackground", "--primary", 0.2);
  set("scrollbarSlider.background", "--muted-foreground", 0.2);
  set("scrollbarSlider.hoverBackground", "--muted-foreground", 0.35);
  set("scrollbarSlider.activeBackground", "--muted-foreground", 0.5);
  colors["scrollbar.shadow"] = "#00000000";
  return { base, inherit: true, rules: [], colors };
}

/** Defines {@link APP_MONACO_THEME} from the palette currently applied to the document root. */
export function defineAppMonacoTheme(monacoEditor: Pick<typeof editor, "defineTheme">): void {
  const root = document.documentElement;
  const style = getComputedStyle(root);
  const base: AppMonacoBaseTheme = root.dataset.theme === "dark" ? "vs-dark" : "vs";
  monacoEditor.defineTheme(APP_MONACO_THEME, buildAppMonacoThemeData((name) => style.getPropertyValue(name), base));
}
