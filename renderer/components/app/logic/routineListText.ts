import { formatRoutineInstant } from "@shared/bots/routines/describe";
import type { Routine, RoutineActivityStats } from "@shared/types/bots/routines.types";

const count = (amount: number, unit: string): string => `${amount} ${amount === 1 ? unit : `${unit}s`}`;

/** The routine row's status line: paused, the next scheduled run or poll, or waiting on its source routine. */
export function routineNextRunText(routine: Pick<Routine, "active" | "nextRunAt" | "timezone" | "trigger" | "autoPausedReason">): string {
  if (!routine.active) return routine.autoPausedReason ? "Paused automatically" : "Paused";
  if (routine.trigger?.kind === "after-routine") return "Waiting for its source routine";
  if (!routine.nextRunAt) return "No upcoming run";
  const at = formatRoutineInstant(routine.nextRunAt, routine.timezone);
  return routine.trigger?.kind === "connector-poll" ? `Next check ${at}` : `Next ${at}`;
}

/** Short phrases summarising a bot's routine activity, such as "3 runs in the last 24 hours". */
export function routineActivityPhrases(stats: RoutineActivityStats): string[] {
  const week = [`${stats.succeededLast7d} done`, `${stats.failedLast7d} failed`, `${stats.skippedLast7d} skipped`];
  return [`${count(stats.runsLast24h, "run")} in the last 24 hours`, `${count(stats.runsLast7d, "run")} in 7 days (${week.join(", ")})`,
    ...(stats.autoPausedCount ? [`${count(stats.autoPausedCount, "routine")} paused automatically`] : [])];
}
