/** How long bots may work on this server. Kept here, so it holds while no desktop is connected. */
export interface BotAllowance {
  /** Null is no limit. */
  set(until: string | null): void;
  /** Why bots cannot work now, for the user; null while they can. */
  paused(): string | null;
}
