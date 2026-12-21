/** Arms a one-shot callback and returns its canceller (`setTimeout` shaped, injectable for tests). */
export type ScheduleTimeout = (callback: () => void, delayMs: number) => () => void;

export interface DueTimerDeps {
  readonly clock: () => number;
  readonly schedule: ScheduleTimeout;
  /** Epoch ms of every pending due instant; read on each `arm`. */
  readonly dueTimes: () => Iterable<number>;
  /** Runs when the earliest instant is reached; the owner re-arms afterwards. */
  readonly onDue: () => void;
  readonly onError: (error: unknown) => void;
}

export interface DueTimer {
  /** Replaces the pending timer with one for the earliest due instant, or none. */
  arm(): void;
  cancel(): void;
}
