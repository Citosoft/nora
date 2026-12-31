import type { SleepBlocker, SleepBlockerDeps } from "@main/types/desktop-lifecycle/desktopLifecycle.types";

/** Holds at most one OS request against idle sleep. The display may still turn off. */
export function createSleepBlocker({ powerSaveBlocker }: SleepBlockerDeps): SleepBlocker {
  let requestId: number | null = null;
  return {
    setActive(active) {
      if (active && requestId === null) requestId = powerSaveBlocker.start("prevent-app-suspension");
      else if (!active && requestId !== null) {
        powerSaveBlocker.stop(requestId);
        requestId = null;
      }
    }
  };
}
