import type { BrowserViewport } from "@shared/ipc/types/computerUseGateway.types";

const DEFAULT_VIEWPORT: BrowserViewport = { width: 1280, height: 800 };
const MIN_VIEWPORT: BrowserViewport = { width: 320, height: 240 };
const MAX_VIEWPORT: BrowserViewport = { width: 2560, height: 1600 };

function clampDimension(dimension: keyof BrowserViewport, requested: number | undefined): number {
  const value = requested ?? DEFAULT_VIEWPORT[dimension];
  return Math.max(MIN_VIEWPORT[dimension], Math.min(value, MAX_VIEWPORT[dimension]));
}

/** The size an agent's page lays out at, whether it is shown in Nora's window or rendered offscreen. */
export function resolveBrowserViewport(requested: Partial<BrowserViewport> = {}): BrowserViewport {
  return {
    width: clampDimension("width", requested.width),
    height: clampDimension("height", requested.height)
  };
}
