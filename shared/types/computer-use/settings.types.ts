/** User-controlled OS desktop computer-use settings. Disabled by default; agents cannot enable it themselves. */
export interface ComputerUseSettings {
  /** Master opt-in for OS desktop computer use (via cua-driver). */
  enabled: boolean;
  /** Whether bot threads (in addition to Nora threads) may request OS desktop window access. */
  allowBots: boolean;
  /** Optional explicit path to the cua-driver executable; null uses bundled/PATH discovery. */
  driverPath: string | null;
}
