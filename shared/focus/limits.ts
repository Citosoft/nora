import { z } from "zod";
import type { TriageLimits } from "@shared/types/focus/home.types";

export const MAX_REVIEW_ITEMS = 20;
export const MAX_DAILY_REVIEWS = 24;
export const REVIEW_INTERVALS = [15, 30, 45, 60, 90, 120, 180, 240, 360, 480, 720, 1440] as const;
export const DEFAULT_TRIAGE_LIMITS = { batchSize: 8, dailyReviews: 4, intervalMinutes: 60 } as const;

export const triageLimitsSchema = z.object({
  batchSize: z.int().min(1).max(MAX_REVIEW_ITEMS).catch(DEFAULT_TRIAGE_LIMITS.batchSize),
  dailyReviews: z.int().min(1).max(MAX_DAILY_REVIEWS).catch(DEFAULT_TRIAGE_LIMITS.dailyReviews),
  intervalMinutes: z.int().refine((minutes) => REVIEW_INTERVALS.some((value) => value === minutes)).catch(DEFAULT_TRIAGE_LIMITS.intervalMinutes)
});

export function parseTriageLimits(value: unknown): TriageLimits {
  return triageLimitsSchema.catch(DEFAULT_TRIAGE_LIMITS).parse(value);
}
