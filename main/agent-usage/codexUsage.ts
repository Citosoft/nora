import type { ToolUsageDetail, ToolUsageInfo, ToolUsagePeriod, ToolUsageWindow } from "@shared/appTypes";
import { z } from "zod";
import type {
  CodexAccountSummary,
  CodexRateLimitSnapshot,
  CodexRateLimitWindow,
  CodexRateLimitsResponse
} from "../types/agent-usage/codexUsage.types";
import { clampPercent, formatUsageResetLabel } from "./toolUsageInfo";

const WEEKLY_MIN_DURATION_MINS = 5 * 24 * 60;
const ONE_WEEK_MINS = 7 * 24 * 60;

const rateLimitWindowSchema = z.object({
  usedPercent: z.number(),
  resetsAt: z.number().nullable().optional(),
  windowDurationMins: z.number().positive().nullable().optional()
}).transform((value): CodexRateLimitWindow => ({
  usedPercent: value.usedPercent,
  resetsAt: value.resetsAt ?? null,
  windowDurationMins: value.windowDurationMins ?? null
}));

const creditsSnapshotSchema = z.object({
  hasCredits: z.boolean(),
  unlimited: z.boolean(),
  balance: z.string().nullable().optional()
}).transform((value) => ({
  hasCredits: value.hasCredits,
  unlimited: value.unlimited,
  balance: value.balance ?? null
}));

const rateLimitSnapshotSchema = z.object({
  limitId: z.string().nullable().optional(),
  limitName: z.string().nullable().optional(),
  planType: z.string().nullable().optional(),
  primary: rateLimitWindowSchema.nullable().optional(),
  secondary: rateLimitWindowSchema.nullable().optional(),
  credits: creditsSnapshotSchema.nullable().optional()
}).transform((value): CodexRateLimitSnapshot => ({
  limitId: value.limitId ?? null,
  limitName: value.limitName ?? null,
  planType: value.planType ?? null,
  primary: value.primary ?? null,
  secondary: value.secondary ?? null,
  credits: value.credits ?? null
}));

const rateLimitsResponseSchema = z.object({
  rateLimits: rateLimitSnapshotSchema,
  rateLimitsByLimitId: z.record(z.string(), rateLimitSnapshotSchema).nullable().optional()
}).transform((value): CodexRateLimitsResponse => ({
  rateLimits: value.rateLimits,
  rateLimitsByLimitId: value.rateLimitsByLimitId ?? null
}));

const accountReadResponseSchema = z.object({
  account: z.object({
    type: z.string(),
    email: z.string().nullable().optional(),
    planType: z.string().nullable().optional()
  }).nullable().optional()
});

const formatCodexPlanType = (planType: string): string =>
  planType
    .split("_")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");

const describeWindowSlot = (
  window: CodexRateLimitWindow,
  slot: "primary" | "secondary"
): { period: ToolUsagePeriod; baseLabel: string; shortLabel: string; rank: number } => {
  const duration = window.windowDurationMins;
  if (duration !== null) {
    if (duration >= WEEKLY_MIN_DURATION_MINS) {
      const baseLabel = duration === ONE_WEEK_MINS ? "Weekly" : `${Math.round(duration / (24 * 60))}-day`;
      return { period: "weekly", baseLabel, shortLabel: "W", rank: 1 };
    }
    const baseLabel = duration % 60 === 0 ? `${duration / 60}-hour` : `${Math.round(duration)}-min`;
    return { period: "session", baseLabel, shortLabel: "H", rank: 0 };
  }
  return slot === "secondary"
    ? { period: "weekly", baseLabel: "Weekly", shortLabel: "W", rank: 1 }
    : { period: "session", baseLabel: "5-hour", shortLabel: "H", rank: 0 };
};

const buildSnapshotWindows = (
  snapshot: CodexRateLimitSnapshot,
  now: Date,
  scope: { idPrefix: string; labelSuffix: string | null }
): ToolUsageWindow[] => {
  const entries: Array<{ slot: "primary" | "secondary"; window: CodexRateLimitWindow }> = [];
  if (snapshot.primary) entries.push({ slot: "primary", window: snapshot.primary });
  if (snapshot.secondary) entries.push({ slot: "secondary", window: snapshot.secondary });

  return entries
    .map(({ slot, window }) => ({ slot, window, meta: describeWindowSlot(window, slot) }))
    .sort((left, right) => left.meta.rank - right.meta.rank)
    .map(({ window, meta }) => ({
      id: scope.idPrefix ? `${scope.idPrefix}:${meta.period}` : meta.period === "session" ? "hourly" : meta.period,
      period: meta.period,
      label: scope.labelSuffix ? `${meta.baseLabel} · ${scope.labelSuffix}` : meta.baseLabel,
      shortLabel: meta.shortLabel,
      percentLeft: clampPercent(100 - window.usedPercent),
      resetsLabel: window.resetsAt !== null ? formatUsageResetLabel(new Date(window.resetsAt * 1000), now) : null
    }));
};

export const parseCodexRateLimitsResponse = (payload: unknown): CodexRateLimitsResponse | null => {
  const parsed = rateLimitsResponseSchema.safeParse(payload);
  return parsed.success ? parsed.data : null;
};

export const parseCodexAccountSummary = (payload: unknown): CodexAccountSummary | null => {
  const parsed = accountReadResponseSchema.safeParse(payload);
  if (!parsed.success || !parsed.data.account) {
    return null;
  }
  return {
    type: parsed.data.account.type,
    email: parsed.data.account.email?.trim() || null,
    planType: parsed.data.account.planType?.trim() || null
  };
};

/**
 * Normalizes Codex app-server rate limits into ordered windows: primary 5-hour then weekly first
 * so the composer rings pick the primary account limits, followed by any model-scoped buckets.
 */
export const buildCodexUsageWindows = (response: CodexRateLimitsResponse, now: Date): ToolUsageWindow[] => {
  const primarySnapshot = response.rateLimits;
  const primaryLimitId = primarySnapshot.limitId ?? "codex";
  const windows = buildSnapshotWindows(primarySnapshot, now, { idPrefix: "", labelSuffix: null });

  if (!response.rateLimitsByLimitId) {
    return windows;
  }

  for (const [key, snapshot] of Object.entries(response.rateLimitsByLimitId)) {
    const limitId = snapshot.limitId ?? key;
    if (limitId === primaryLimitId) {
      continue;
    }
    const scopeLabel = snapshot.limitName?.trim() || limitId;
    windows.push(...buildSnapshotWindows(snapshot, now, { idPrefix: limitId, labelSuffix: scopeLabel }));
  }

  return windows;
};

export const buildCodexUsageDetails = (
  response: CodexRateLimitsResponse,
  account: CodexAccountSummary | null = null
): ToolUsageDetail[] => {
  const details: ToolUsageDetail[] = [];
  const rawPlan = response.rateLimits.planType ?? account?.planType ?? null;
  if (rawPlan && rawPlan !== "unknown") {
    details.push({ label: "Plan", value: formatCodexPlanType(rawPlan) });
  }
  const credits = response.rateLimits.credits;
  if (credits?.unlimited) {
    details.push({ label: "Credits", value: "Unlimited" });
  } else if (credits?.hasCredits && credits.balance) {
    details.push({ label: "Credits", value: credits.balance });
  }
  return details;
};

export const classifyCodexUsageError = (
  error: unknown,
  account: CodexAccountSummary | null = null
): { status: ToolUsageInfo["status"]; notice: string } => {
  if (account?.type === "apiKey") {
    return {
      status: "unavailable",
      notice: "Codex is using an API key, so there are no subscription usage limits to show."
    };
  }
  const message = error instanceof Error ? error.message : String(error ?? "");
  if (/auth|sign.?in|unauthenticated|not logged in|login required/i.test(message)) {
    return {
      status: "unavailable",
      notice: "Codex is not signed in with a ChatGPT account, so there are no usage limits to show."
    };
  }
  if (/did not respond|timed?\s*out/i.test(message)) {
    return { status: "error", notice: "Codex usage check timed out." };
  }
  if (/error sending request|enotfound|econnrefused|network|fetch failed/i.test(message)) {
    return { status: "error", notice: "Codex usage could not be reached." };
  }
  return { status: "error", notice: "Codex did not return usage information." };
};
