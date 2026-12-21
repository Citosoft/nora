import type { LoopTriggerStatus } from "@shared/types/loopTrigger.types";
import type { TriggerStatusFormat, TriggerStatusLine, TriggerStatusTone } from "@/components/app/types/workflowTriggerStatus.types";

const DAY_MS = 24 * 60 * 60_000;
const TONE_BY_OUTCOME: Record<NonNullable<LoopTriggerStatus["lastFired"]>["outcome"], TriggerStatusTone> = {
  started: "ok", skipped: "warning", failed: "error"
};

/** "09:00" within a day of `now`, "Mon 15 Dec, 09:00" further out, so a daily schedule and a monthly one both read naturally. */
export function formatTriggerTime(iso: string, nowMs: number, format: TriggerStatusFormat = {}): string {
  const at = new Date(iso);
  const near = Math.abs(at.getTime() - nowMs) < DAY_MS;
  return new Intl.DateTimeFormat(format.locale, {
    ...(near ? {} : { weekday: "short", day: "numeric", month: "short" }),
    hour: "2-digit", minute: "2-digit", ...(format.timeZone ? { timeZone: format.timeZone } : {})
  }).format(at);
}

/** The lines shown under a workflow whose trigger is switched on: when it runs next and what the last automatic start did. */
export function describeTriggerStatus(status: LoopTriggerStatus | undefined, nowMs: number, format: TriggerStatusFormat = {}): TriggerStatusLine[] {
  if (!status) return [];
  const lines: TriggerStatusLine[] = [];
  if (status.nextRunAt) {
    const verb = Date.parse(status.nextRunAt) <= nowMs ? "Due now" : `Next: ${formatTriggerTime(status.nextRunAt, nowMs, format)}`;
    lines.push({ tone: "neutral", text: verb });
  }
  const last = status.lastFired;
  if (last) {
    const when = formatTriggerTime(last.at, nowMs, format);
    const text = last.outcome === "started" ? `Last started ${when}` : `${last.outcome === "failed" ? "Failed" : "Skipped"} ${when}: ${last.message}`;
    lines.push({ tone: TONE_BY_OUTCOME[last.outcome], text });
  }
  return lines;
}
