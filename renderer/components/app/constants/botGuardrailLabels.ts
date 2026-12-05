import type { QuietHoursPolicy } from "@shared/types/bots/guardrails.types";

export const QUIET_HOURS_POLICY_LABELS: Readonly<Record<QuietHoursPolicy, string>> = {
  skip: "Skip runs during quiet hours",
  defer: "Run when quiet hours end"
};
