import type { RoutineMissedPolicy, RoutineSchedule } from "@shared/types/bots/routines.types";

export interface MissedSettlementInput {
  readonly schedule: RoutineSchedule;
  readonly timezone: string;
  readonly missedPolicy: RoutineMissedPolicy;
  /** The ISO instant that was due while the app was closed. */
  readonly nextRunAt: string;
  readonly now: Date;
}

/** What to record for occurrences that came due while the app was closed. */
export interface MissedRecord {
  readonly scheduledFor: string;
  readonly count: number;
  readonly until: string | null;
}

export type MissedSettlement =
  /** Nothing to change; the item stays due and runs now (`run-once` on a one-time schedule). */
  | { readonly kind: "keep" }
  | {
      readonly kind: "settle";
      readonly record: MissedRecord | null;
      readonly nextRunAt: string | null;
      /** True when the item has no further occurrence (a missed one-time schedule). */
      readonly deactivate: boolean;
    };
