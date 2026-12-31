export interface WaitIdleOptions {
  /** How many agents are working now. */
  count(): number;
  onWaiting(working: number): void;
  /** Resolves when it is time to look again, or as soon as the wait is cancelled. */
  delay(): Promise<void>;
  signal: AbortSignal;
}
