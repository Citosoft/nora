import type { UsageRecord } from "@shared/types/org-server/usage.types";

/** A completed two-second turn finishing at the given instant, with sensible defaults for every other field. */
export function usageRecord(id: string, finishedAt: string, overrides: Partial<UsageRecord> = {}): UsageRecord {
  return {
    id,
    startedAt: new Date(Date.parse(finishedAt) - 2_000).toISOString(),
    finishedAt,
    outcome: "completed",
    origin: "thread",
    botName: null,
    botAvatar: null,
    provider: "claude",
    model: "claude-sonnet",
    usage: { inputTokens: 100, outputTokens: 10 },
    cost: { amount: 0.25, currency: "USD" },
    tools: [],
    category: "writing",
    summary: "Draft the weekly update",
    ...overrides
  };
}
