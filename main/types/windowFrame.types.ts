import type { WindowCornerMode } from "@shared/ipc/types/systemGateway.types";

export interface MainWindowFrameInput {
  platform: NodeJS.Platform;
  osRelease: string;
  hardwareAccelerationEnabled: boolean;
  glassIntensity: number;
  env: NodeJS.ProcessEnv;
}

export interface MainWindowFrameOptions {
  frame: false;
  roundedCorners?: boolean;
  thickFrame?: boolean;
  transparent?: boolean;
  backgroundColor?: string;
}

export interface MainWindowFrameConfig {
  /** BrowserWindow constructor options for the main window frame, rounding, and backing surface. */
  browserWindowOptions: MainWindowFrameOptions;
  /** How rounded corners are applied while the window is restored. */
  cornerMode: WindowCornerMode;
  /**
   * Keeps the native Linux window backing transparent even at 0% glass so renderer CSS corner
   * clipping does not expose opaque rectangular corner triangles behind the border radius.
   */
  preserveTransparentBacking: boolean;
}
