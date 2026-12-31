import type { WindowAppearancePayload, WindowAppearanceResult } from "@shared/types/appearance/glassIntensity.types";

export interface GlassTargetWindow {
  isDestroyed(): boolean;
  setBackgroundColor(backgroundColor: string): void;
  setVibrancy(type: "under-window" | null): void;
  setBackgroundMaterial(material: "none" | "acrylic"): void;
}

export interface InitialWindowGlassOptions {
  backgroundColor: string;
  transparent?: boolean;
  vibrancy?: "under-window";
  visualEffectState?: "active";
  backgroundMaterial?: "acrylic";
}

export interface WindowGlassStateInput {
  glassIntensity: number;
  hardwareAccelerationEnabled: boolean;
  platform: NodeJS.Platform;
}

export interface ApplyWindowAppearanceInput extends WindowAppearancePayload {
  hardwareAccelerationEnabled: boolean;
}

export interface WindowGlassControllerDeps {
  platform: NodeJS.Platform;
  setThemeSource: (source: "system" | "light" | "dark") => void;
}

export interface WindowGlassRegistration {
  initiallyTransparent: boolean;
  /**
   * When true on Linux, the window keeps `#00000000` even at 0% glass so client-side rounded
   * corners stay clipped cleanly without exposing opaque corner triangles.
   */
  preserveTransparentBacking?: boolean;
}

export interface WindowGlassController {
  registerWindow(window: GlassTargetWindow, registration: WindowGlassRegistration): void;
  applyAppearance(window: GlassTargetWindow | null, input: ApplyWindowAppearanceInput): WindowAppearanceResult;
}
