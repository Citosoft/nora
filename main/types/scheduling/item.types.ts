import type { RoutineMissedPolicy, RoutineSchedule } from "@shared/types/bots/routines.types";

export type ScheduledTriggerKind = "schedule" | "connector-poll" | "after-routine";

/** The part of a routine or workflow trigger the scheduling core reads. */
export interface ScheduledItem {
  readonly id: string;
  readonly active: boolean;
  readonly schedule: RoutineSchedule;
  readonly timezone: string;
  readonly missedPolicy: RoutineMissedPolicy;
  /** ISO instant the item is next due; null when nothing is pending. */
  readonly nextRunAt: string | null;
  /** Absent means a plain wall-clock schedule. */
  readonly trigger?: { readonly kind: ScheduledTriggerKind };
}
