import type { UsageCategory, UsageSummary, UsageSummaryQuery } from "@shared/types/org-server/usage.types";
import type { UsageDayPoint, UsageRangeDays } from "@shared/types/org-server/usageInsights.types";

const DAY_MS = 24 * 60 * 60 * 1000;
export const USAGE_RANGE_OPTIONS: readonly UsageRangeDays[] = [7, 30, 90];

const utcDay = (time: number): string => new Date(time).toISOString().slice(0, 10);

/** The last `days` UTC days, today included. */
export function usageRange(days: UsageRangeDays, now: number): UsageSummaryQuery {
  return { from: utcDay(now - (days - 1) * DAY_MS), to: utcDay(now) };
}

/** One point per day in the range, so quiet days show as empty rather than disappearing. */
export function usageDayPoints(summary: Pick<UsageSummary, "from" | "to" | "byDay">): UsageDayPoint[] {
  const byDay = new Map(summary.byDay.map((entry) => [entry.day, entry]));
  const points: UsageDayPoint[] = [];
  for (let time = Date.parse(`${summary.from}T00:00:00Z`); utcDay(time) <= summary.to; time += DAY_MS) {
    const day = utcDay(time);
    const entry = byDay.get(day);
    points.push({ day, runs: entry?.runs ?? 0, failedRuns: entry?.failedRuns ?? 0, activeMembers: entry?.activeMembers ?? 0 });
  }
  return points;
}

export const USAGE_CATEGORY_LABELS: Readonly<Record<UsageCategory, string>> = {
  writing: "Writing and answers",
  research: "Research",
  data: "Updating records",
  communication: "Sending messages",
  coding: "Coding",
  automation: "Automation",
  other: "Other"
};

const ORIGIN_LABELS: Readonly<Record<string, string>> = {
  thread: "Threads",
  child: "Sub-threads",
  bot: "Bot chats",
  "bot-direct": "Direct bot chats",
  group: "Group chats",
  branch: "Branches",
  imported: "Imported threads",
  workflow: "Workflows",
  task: "Tasks",
  "task-import": "Task imports",
  app: "App building",
  worker: "Worker threads",
  "side-chat": "Side chats"
};

export function usageOriginLabel(origin: string): string {
  return ORIGIN_LABELS[origin] ?? origin;
}

const compact = new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 });
export const formatUsageCount = (value: number): string => compact.format(value);

/** Costs come per currency because providers report their own; amounts below a cent still show as spend. */
export function formatUsageCosts(costs: UsageSummary["totals"]["costs"]): string {
  if (!costs.length) return "Not reported";
  return costs.map(({ currency, amount }) => new Intl.NumberFormat(undefined, { style: "currency", currency,
    minimumFractionDigits: 2, maximumFractionDigits: amount > 0 && amount < 0.01 ? 4 : 2 }).format(amount)).join(" · ");
}

export function formatUsageDuration(ms: number): string {
  const minutes = Math.round(ms / 60_000);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  return minutes % 60 ? `${hours}h ${minutes % 60}m` : `${hours}h`;
}

export function formatUsageDay(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString(undefined, { day: "numeric", month: "short", timeZone: "UTC" });
}

/**
 * What a member's Nora sends to their org for each finished turn, and what it never sends. Shown to every member so
 * collection is never invisible; keep it in step with `buildUsageRecord` in `main/org-server/usage/record.ts`.
 */
export const USAGE_SHARED_FIELDS: readonly string[] = [
  "When the turn ran, how long it took and whether it finished",
  "The kind of thread, and the bot's name and avatar when a bot ran it",
  "The AI provider and model, tokens used and any cost the provider reports",
  "Connector tool names (for example gmail.send_email) and how often they failed; other tools by type only",
  "A work category worked out on your computer, and the thread's title"
];
export const USAGE_PRIVATE_FIELDS: readonly string[] = [
  "Your messages, the AI's replies and attachments",
  "File contents, commands, web addresses and tool inputs or outputs"
];
