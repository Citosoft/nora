import { createHash } from "node:crypto";
import { ORG_LIMITS } from "@shared/org-server/constants";
import type { UsageRecord, UsageTool } from "@shared/types/org-server/usage.types";
import type { UsageRecordInput } from "@main/types/org-server/usage.types";
import { conversationOrigin } from "@main/helpers/analytics/runAnalytics";
import { categorizeUsage } from "./categorize";

const clip = (text: string, max: number): string | null => {
  const trimmed = text.trim();
  return trimmed ? trimmed.slice(0, max) : null;
};

/** Stable per turn, so uploading the same turn twice is recognised by the server as a duplicate. */
export function usageRecordId(runId: string): string {
  return createHash("sha256").update(`nora-usage:${runId}`).digest("base64url").slice(0, 32);
}

function topTools(tools: readonly UsageTool[]): UsageTool[] {
  return [...tools].sort((a, b) => b.calls - a.calls || a.name.localeCompare(b.name)).slice(0, ORG_LIMITS.usageToolsPerRecord);
}

/** The usage record for a settled turn, or null while it is still running. Reads metadata only, never content. */
export function buildUsageRecord({ conversation, run, tools }: UsageRecordInput): UsageRecord | null {
  if (run.state !== "completed" && run.state !== "failed" && run.state !== "interrupted") return null;
  const startedAt = run.startedAt ?? run.createdAt;
  const finishedAt = Date.parse(run.updatedAt) >= Date.parse(startedAt) ? run.updatedAt : startedAt;
  const binding = run.provider ?? conversation.provider;
  const origin = conversationOrigin(conversation);
  const recorded = topTools(tools);
  return {
    id: usageRecordId(run.id),
    startedAt,
    finishedAt,
    outcome: run.state,
    origin: origin.slice(0, 40),
    botName: conversation.bot ? clip(conversation.bot.name, 120) : null,
    botAvatar: conversation.bot?.avatar ?? null,
    provider: binding.kind.slice(0, 60),
    model: clip(run.servedModel ?? binding.model, 120),
    usage: run.usage ? { inputTokens: run.usage.inputTokens, outputTokens: run.usage.outputTokens,
      ...(run.usage.cachedInputTokens !== undefined ? { cachedInputTokens: run.usage.cachedInputTokens } : {}) } : null,
    cost: run.cost ?? null,
    tools: recorded,
    category: categorizeUsage(recorded, origin),
    summary: clip(conversation.title, ORG_LIMITS.usageSummaryMaxLength)
  };
}
