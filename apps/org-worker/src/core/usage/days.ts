import { OrgFailure } from "../orgFailure";

const DAY_MS = 86_400_000;

/** The UTC `YYYY-MM-DD` day an instant falls on. */
export function utcDay(instant: Date | number): string {
  return new Date(instant).toISOString().slice(0, 10);
}

/** Midnight UTC of a `YYYY-MM-DD` day, refusing shapes that are not real dates such as `2026-02-30`. */
export function dayStart(day: string): number {
  const start = Date.parse(`${day}T00:00:00.000Z`);
  if (Number.isNaN(start) || utcDay(start) !== day) throw new OrgFailure("invalid", `${day} is not a valid date.`);
  return start;
}

/** How many days an inclusive range covers. */
export function inclusiveDays(from: string, to: string): number {
  return Math.round((dayStart(to) - dayStart(from)) / DAY_MS) + 1;
}

/** The oldest day still kept: rows on earlier days are refused and pruned. */
export function retentionCutoffDay(now: Date, retentionDays: number): string {
  return utcDay(now.getTime() - retentionDays * DAY_MS);
}

/** Latest finish time accepted, allowing for desktop clocks running a little ahead. */
export function latestAcceptedFinish(now: Date): number {
  return now.getTime() + DAY_MS;
}
