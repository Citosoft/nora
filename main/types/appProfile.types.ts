/**
 * The on-disk profile one Nora process owns. Development builds use their own profile so schema or
 * storage changes made while developing never reach the data an installed release reads.
 */
export type AppProfile =
  /** Electron's default userData directory and `~/.nora`, exactly as every released version uses them. */
  | { kind: "installed"; noraRoot: string }
  /** Development builds only; each named profile has its own state root and userData (sign-in, single-instance lock). */
  | { kind: "development"; noraRoot: string; userDataDirectory: string };

export interface AppProfileInput {
  isPackaged: boolean;
  homeDirectory: string;
  /** Electron's per-user application data directory (`app.getPath("appData")`). */
  appDataDirectory: string;
  productName: string;
  /** Names an extra development profile so several dev instances (for example two signed-in accounts) can run side by side. */
  developmentProfileName?: string;
}
