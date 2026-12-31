import type { PlatformNavigatorLike, RendererPlatform } from "@/components/app/types/windowChrome.types";

/** Normalizes OS or browser platform strings to the renderer's three desktop targets. */
export function normalizeRendererPlatform(platform: string | null | undefined): RendererPlatform {
  const normalized = (platform ?? "").trim().toLowerCase();
  if (normalized.includes("darwin") || normalized.includes("mac")) {
    return "darwin";
  }
  if (normalized.includes("win")) {
    return "win32";
  }
  return "linux";
}

/** Detects the current platform synchronously before the main process reports WindowState. */
export function detectRendererPlatform(
  nav: PlatformNavigatorLike | null = typeof navigator !== "undefined" ? (navigator as PlatformNavigatorLike) : null
): RendererPlatform {
  return normalizeRendererPlatform(nav?.userAgentData?.platform || nav?.platform);
}

/** Windows and Linux opt into custom subtle scrollbars; macOS keeps native overlay scrollbars. */
export function usesSubtleDesktopScrollbars(platform: string | null | undefined): boolean {
  return normalizeRendererPlatform(platform) !== "darwin";
}

/** Writes `data-platform` on the root element so platform-scoped CSS applies consistently. */
export function applyWindowPlatform(
  platform: string | null | undefined,
  root: HTMLElement | null = typeof document !== "undefined" ? document.documentElement : null
): RendererPlatform {
  const resolved = normalizeRendererPlatform(platform);
  if (root) {
    root.dataset.platform = resolved;
  }
  return resolved;
}
