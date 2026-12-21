import { missedOccurrences } from "@shared/bots/routines/schedule";
import type { MissedSettlement, MissedSettlementInput } from "@main/types/scheduling/missed.types";

/**
 * Settles occurrences that came due while the app was closed: they are summarised (never replayed), and
 * `run-once` keeps the newest due so it runs now. The owner records the summary and saves the new state.
 */
export function settleMissedOccurrences(input: MissedSettlementInput): MissedSettlement {
  const { schedule, timezone, missedPolicy, nextRunAt, now } = input;
  if (schedule.kind === "once") {
    return missedPolicy === "skip"
      ? { kind: "settle", record: { scheduledFor: nextRunAt, count: 1, until: null }, nextRunAt: null, deactivate: true }
      : { kind: "keep" };
  }
  const runOnce = missedPolicy === "run-once";
  const missed = missedOccurrences(schedule, timezone, new Date(nextRunAt), now);
  const dropped = runOnce ? missed.count - (missed.truncated ? 0 : 1) : missed.count;
  const until = runOnce ? missed.previous : missed.last;
  return {
    kind: "settle",
    record: dropped > 0 && until ? { scheduledFor: nextRunAt, count: dropped, until: dropped > 1 ? until.toISOString() : null } : null,
    nextRunAt: (runOnce ? missed.last : missed.next).toISOString(),
    deactivate: false
  };
}
