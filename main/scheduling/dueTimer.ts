import type { DueTimer, DueTimerDeps, ScheduleTimeout } from "@main/types/scheduling/timer.types";

/** setTimeout cannot wait longer than ~24.8 days; long waits re-arm in steps instead. */
export const MAX_TIMER_MS = 6 * 60 * 60_000;

export const defaultSchedule: ScheduleTimeout = (callback, delayMs) => {
  const timer = setTimeout(callback, delayMs);
  timer.unref?.();
  return () => clearTimeout(timer);
};

/** One timer for the earliest due instant; a throwing `onDue` is reported and the timer re-armed. */
export function createDueTimer(deps: DueTimerDeps): DueTimer {
  let cancelPending: (() => void) | null = null;
  const cancel = (): void => { cancelPending?.(); cancelPending = null; };
  const arm = (): void => {
    cancel();
    let earliest = Infinity;
    for (const at of deps.dueTimes()) if (at < earliest) earliest = at;
    if (earliest === Infinity) return;
    const delay = Math.min(Math.max(0, earliest - deps.clock()), MAX_TIMER_MS);
    cancelPending = deps.schedule(() => {
      cancelPending = null;
      try { deps.onDue(); } catch (error) { deps.onError(error); arm(); }
    }, delay);
  };
  return { arm, cancel };
}
