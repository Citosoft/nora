import { normalizeGlassIntensity } from "@shared/appearance/glassIntensity";
import type { MainWindowFrameConfig, MainWindowFrameInput } from "@main/types/windowFrame.types";

const TRANSPARENT_BACKGROUND = "#00000000";
const WINDOWS_11_MIN_BUILD = 22000;

/**
 * Desktop environments whose default X11 sessions run a compositing window manager capable of
 * alpha-blending transparent frameless windows without drawing opaque black corners.
 */
const COMPOSITED_LINUX_DESKTOPS = new Set([
  "gnome",
  "kde",
  "plasma",
  "cinnamon",
  "x-cinnamon",
  "budgie",
  "pantheon",
  "deepin",
  "dde",
  "cosmic",
  "unity",
  "ubuntu",
  "pop",
  "mate",
  "xfce",
  "xfce4",
  "zorin",
  "elementary",
  "hyprland",
  "sway"
]);

export function isWindows11OrNewer(osRelease: string): boolean {
  const match = /^(\d+)\.(\d+)\.(\d+)/.exec(osRelease.trim());
  if (!match) {
    return false;
  }
  const major = Number(match[1]);
  const minor = Number(match[2]);
  const build = Number(match[3]);
  if (!Number.isFinite(major) || !Number.isFinite(minor) || !Number.isFinite(build)) {
    return false;
  }
  return major > 10 || (major === 10 && minor > 0) || (major === 10 && minor === 0 && build >= WINDOWS_11_MIN_BUILD);
}

export function isLinuxCompositedSession(env: NodeJS.ProcessEnv): boolean {
  const sessionType = env.XDG_SESSION_TYPE?.trim().toLowerCase() ?? "";
  if (sessionType === "wayland" || Boolean(env.WAYLAND_DISPLAY?.trim())) {
    return true;
  }

  const desktopTokens = [env.XDG_CURRENT_DESKTOP, env.DESKTOP_SESSION]
    .filter((value): value is string => typeof value === "string" && value.trim().length > 0)
    .flatMap((value) => value.split(":"))
    .map((token) => token.trim().toLowerCase())
    .filter(Boolean);

  return desktopTokens.some((token) => COMPOSITED_LINUX_DESKTOPS.has(token));
}

/**
 * Resolves the main window's frame and corner strategy per platform.
 *
 * Platform behavior and limits (Electron 42):
 * - macOS (`darwin`): native Cocoa rounded corners on frameless windows (`roundedCorners: true`);
 *   macOS squares corners in full-screen and provides native shadows and resize edges.
 * - Windows (`win32`): keep `thickFrame: true` and `roundedCorners: true` with an opaque or
 *   `backgroundMaterial: "acrylic"` surface—never `transparent: true`, which strips `WS_THICKFRAME`
 *   (breaking edge resizing, Aero Snap, shadows, animations, and acrylic backdrops, and causing DWM
 *   white-corner artifacts on focus loss). Windows 11 Build 22000+ rounds restored windows natively
 *   via DWM (`DWMWCP_ROUND`) and squares maximized/full-screen windows; Windows 10 (build < 22000)
 *   has no DWM corner preference API and stays square. Note: upstream Electron `#46753` can still
 *   affect drag-to-snap restore corners when Windows 11 Acrylic is enabled.
 * - Linux (`linux`): Electron 42 only supports native `roundedCorners` on `darwin` and `win32`
 *   (Linux CSD rounded corners land in Electron 43 via `electron/electron#51459`). On Wayland and
 *   recognized composited X11 desktops with hardware acceleration enabled, Nora uses a transparent
 *   frameless backing (`transparent: true`, `#00000000`) with renderer CSS corner clipping in the
 *   restored state (`data-window-corners="css"`) and square edges when maximized or full-screen
 *   (`data-window-corners="square"`, zero transparent corner gaps, `0px` outer padding so native
 *   edge resizing stays aligned with the visible edge). Software-rendered sessions and bare/headless
 *   X11 sessions without a compositor stay opaque and square at 0% glass to avoid black corners;
 *   if a user explicitly enables glass (> 0%) with GPU acceleration on a custom X11 compositor,
 *   the transparent window enables CSS corner rounding as well.
 */
export function resolveMainWindowFrameConfig({
  platform,
  osRelease,
  hardwareAccelerationEnabled,
  glassIntensity,
  env
}: MainWindowFrameInput): MainWindowFrameConfig {
  if (platform === "darwin") {
    return {
      browserWindowOptions: {
        frame: false,
        roundedCorners: true
      },
      cornerMode: "native",
      preserveTransparentBacking: false
    };
  }

  if (platform === "win32") {
    return {
      browserWindowOptions: {
        frame: false,
        thickFrame: true,
        roundedCorners: true
      },
      cornerMode: isWindows11OrNewer(osRelease) ? "native" : "none",
      preserveTransparentBacking: false
    };
  }

  if (platform === "linux") {
    if (hardwareAccelerationEnabled && isLinuxCompositedSession(env)) {
      return {
        browserWindowOptions: {
          frame: false,
          transparent: true,
          backgroundColor: TRANSPARENT_BACKGROUND
        },
        cornerMode: "css",
        preserveTransparentBacking: true
      };
    }

    // Even when compositor detection is conservative (e.g. tiling WM + picom), an explicit glass
    // intensity > 0 already starts the Linux window transparent, so CSS corner clipping is safe.
    const glassStartsTransparent = hardwareAccelerationEnabled && normalizeGlassIntensity(glassIntensity) > 0;
    return {
      browserWindowOptions: {
        frame: false
      },
      cornerMode: glassStartsTransparent ? "css" : "none",
      preserveTransparentBacking: false
    };
  }

  return {
    browserWindowOptions: {
      frame: false
    },
    cornerMode: "none",
    preserveTransparentBacking: false
  };
}
