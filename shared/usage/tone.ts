import type { UsageTone } from "@shared/types/usage.types";

const WARNING_PERCENT_USED = 75;
const CRITICAL_PERCENT_USED = 90;

/** How close a limit is to running out; the same thresholds colour usage on the desktop and on phones. */
export function usageTone(percentUsed: number): UsageTone {
  if (percentUsed >= CRITICAL_PERCENT_USED) return "critical";
  return percentUsed >= WARNING_PERCENT_USED ? "warning" : "normal";
}
