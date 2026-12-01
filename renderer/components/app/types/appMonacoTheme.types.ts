/** Reads one of the app's HSL-triplet CSS variables (such as `--card`) from the active palette. */
export type AppPaletteReader = (cssVariable: string) => string;

export type AppMonacoBaseTheme = "vs" | "vs-dark";
