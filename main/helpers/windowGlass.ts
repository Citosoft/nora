import { normalizeGlassIntensity } from "@shared/appearance/glassIntensity";
import type { WindowAppearanceResult } from "@shared/types/appearance/glassIntensity.types";
import type {
  ApplyWindowAppearanceInput,
  GlassTargetWindow,
  InitialWindowGlassOptions,
  WindowGlassController,
  WindowGlassControllerDeps,
  WindowGlassStateInput
} from "@main/types/windowGlass.types";

const DARK_OPAQUE_BACKGROUND = "#0b0d12";
const LIGHT_OPAQUE_BACKGROUND = "#ffffff";
const TRANSPARENT_BACKGROUND = "#00000000";

function isGlassSupportedAndEnabled(glassIntensity: number, hardwareAccelerationEnabled: boolean): boolean {
  return hardwareAccelerationEnabled && normalizeGlassIntensity(glassIntensity) > 0;
}

export function getInitialWindowGlassOptions({
  glassIntensity,
  hardwareAccelerationEnabled,
  platform
}: WindowGlassStateInput): InitialWindowGlassOptions {
  if (!isGlassSupportedAndEnabled(glassIntensity, hardwareAccelerationEnabled)) {
    return { backgroundColor: DARK_OPAQUE_BACKGROUND };
  }
  if (platform === "darwin") {
    return {
      backgroundColor: TRANSPARENT_BACKGROUND,
      vibrancy: "under-window",
      visualEffectState: "active"
    };
  }
  if (platform === "win32") {
    return {
      backgroundColor: TRANSPARENT_BACKGROUND,
      backgroundMaterial: "acrylic"
    };
  }
  if (platform === "linux") {
    return {
      backgroundColor: TRANSPARENT_BACKGROUND,
      transparent: true
    };
  }
  return { backgroundColor: DARK_OPAQUE_BACKGROUND };
}

export function createWindowGlassController({
  platform,
  setThemeSource
}: WindowGlassControllerDeps): WindowGlassController {
  const enabledByWindow = new WeakMap<GlassTargetWindow, boolean>();
  const initialTransparentByWindow = new WeakMap<GlassTargetWindow, boolean>();
  const preserveTransparentBackingByWindow = new WeakMap<GlassTargetWindow, boolean>();

  return {
    registerWindow(window, { initiallyTransparent, preserveTransparentBacking = false }) {
      enabledByWindow.set(window, initiallyTransparent);
      initialTransparentByWindow.set(window, initiallyTransparent);
      preserveTransparentBackingByWindow.set(window, preserveTransparentBacking);
    },

    applyAppearance(window, input: ApplyWindowAppearanceInput): WindowAppearanceResult {
      if (input.themeMode === "system" || input.themeMode === "light" || input.themeMode === "dark") {
        setThemeSource(input.themeMode);
      }

      if (!window || window.isDestroyed()) {
        return { requiresRestart: false };
      }

      const shouldEnable = isGlassSupportedAndEnabled(input.glassIntensity, input.hardwareAccelerationEnabled);
      const previouslyEnabled = enabledByWindow.get(window);

      if (platform === "linux") {
        const initiallyTransparent = initialTransparentByWindow.get(window) ?? false;
        const preserveTransparentBacking = preserveTransparentBackingByWindow.get(window) ?? false;
        if (preserveTransparentBacking && initiallyTransparent) {
          window.setBackgroundColor(TRANSPARENT_BACKGROUND);
          enabledByWindow.set(window, shouldEnable);
          return { requiresRestart: false };
        }
        window.setBackgroundColor(
          shouldEnable && initiallyTransparent
            ? TRANSPARENT_BACKGROUND
            : input.resolvedTheme === "light" ? LIGHT_OPAQUE_BACKGROUND : DARK_OPAQUE_BACKGROUND
        );
        enabledByWindow.set(window, shouldEnable && initiallyTransparent);
        // Linux Electron transparent windows are constructor-only, so crossing 0% <-> >0% needs a relaunch.
        return { requiresRestart: shouldEnable !== initiallyTransparent };
      }

      if (shouldEnable) {
        if (previouslyEnabled === true) {
          return { requiresRestart: false };
        }
        window.setBackgroundColor(TRANSPARENT_BACKGROUND);
        if (platform === "darwin") {
          window.setVibrancy("under-window");
        } else if (platform === "win32") {
          try {
            window.setBackgroundMaterial("acrylic");
          } catch {
            // Older Windows builds without DWM acrylic support fall back to CSS glass translucency.
          }
        }
        enabledByWindow.set(window, true);
        return { requiresRestart: false };
      }

      if (previouslyEnabled !== false) {
        if (platform === "darwin") {
          window.setVibrancy(null);
        } else if (platform === "win32") {
          try {
            window.setBackgroundMaterial("none");
          } catch {
            // Ignore when background material is unsupported on this Windows version.
          }
        }
      }
      window.setBackgroundColor(input.resolvedTheme === "light" ? LIGHT_OPAQUE_BACKGROUND : DARK_OPAQUE_BACKGROUND);
      enabledByWindow.set(window, false);
      return { requiresRestart: false };
    }
  };
}
