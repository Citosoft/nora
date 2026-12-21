import type { OrgEventSocketHandlers, Scheduler } from "@main/types/org-server/orgServer.types";

/** Timers that run only when the test advances them. */
export function manualScheduler(): Scheduler & { advance(ms: number): void; pending(): number } {
  let now = 0;
  let timers: { at: number; callback: () => void; cancelled: boolean }[] = [];
  return {
    setTimeout(callback, delayMs) {
      const timer = { at: now + delayMs, callback, cancelled: false };
      timers.push(timer);
      return { cancel: () => { timer.cancelled = true; } };
    },
    advance(ms) {
      const until = now + ms;
      for (;;) {
        const due = timers.filter((timer) => !timer.cancelled && timer.at <= until).sort((a, b) => a.at - b.at)[0];
        if (!due) break;
        now = due.at; due.cancelled = true; due.callback();
      }
      now = until;
      timers = timers.filter((timer) => !timer.cancelled);
    },
    pending: () => timers.filter((timer) => !timer.cancelled).length
  };
}

export interface FakeSocket {
  url: string;
  token: string;
  sent: string[];
  closed: boolean;
  handlers: OrgEventSocketHandlers;
}

export const flush = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
