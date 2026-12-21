/** One app panel pinned to Work Home. */
export interface HomeWidgetRef { appId: string; panelId: string; }

/** Pinning and unpinning for the panel buttons inside an open app. */
export interface AppHomePins {
  isPinned(panelId: string): boolean;
  /** False when pinning one more would pass the limit; unpinning is always allowed. */
  canPin(panelId: string): boolean;
  toggle(panelId: string): void;
}
