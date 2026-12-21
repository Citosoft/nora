import { ORG_LIMITS } from "@shared/org-server/constants";
import type { IngestUsageRequest, IngestUsageResponse, UsageRecord } from "@shared/types/org-server/usage.types";
import type { OrgContext } from "../context";
import { requireMember } from "../members";
import { latestAcceptedFinish, retentionCutoffDay, utcDay } from "./days";
import type { Actor } from "../../types/core.types";

/** Rows deleted per ingest, so pruning a long-idle org spreads over several uploads instead of one large write. */
const PRUNE_BATCH_SIZE = 500;

/**
 * Stores a member's usage records. The caller owns every record, whatever the body says, and a record already stored
 * for them (a retried upload) counts as a duplicate. Records outside the retention window, or finishing more than a
 * day ahead, are counted as rejected rather than failing the batch. Nothing is added to the activity feed, which stays
 * free of per-turn noise.
 */
export function ingestUsage(context: OrgContext, actor: Actor, request: IngestUsageRequest): IngestUsageResponse {
  requireMember(context, actor);
  const now = context.clock.now();
  const cutoffDay = retentionCutoffDay(now, ORG_LIMITS.usageRetentionDays);
  const latestFinish = latestAcceptedFinish(now);
  pruneExpiredUsage(context, cutoffDay);

  let accepted = 0;
  let duplicates = 0;
  let rejected = 0;
  for (const record of request.records) {
    const finishedAt = Date.parse(record.finishedAt);
    const day = utcDay(finishedAt);
    if (day < cutoffDay || finishedAt > latestFinish) {
      rejected += 1;
    } else if (insertRecord(context, actor.userId, record, day)) {
      accepted += 1;
    } else {
      duplicates += 1;
    }
  }
  return { accepted, duplicates, rejected };
}

/** Inserts one record, returning false when the member already stored it. */
function insertRecord(context: OrgContext, userId: string, record: UsageRecord, day: string): boolean {
  const inserted = context.db.all(
    `INSERT OR IGNORE INTO usage_records (
       user_id, record_id, started_at, finished_at, day, outcome, origin, bot_name, bot_avatar_json, provider, model,
       input_tokens, output_tokens, cached_input_tokens, cost_amount, cost_currency, category, summary, duration_ms, tools_json
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     RETURNING record_id`,
    userId,
    record.id,
    record.startedAt,
    record.finishedAt,
    day,
    record.outcome,
    record.origin,
    record.botName,
    record.botAvatar === null ? null : JSON.stringify(record.botAvatar),
    record.provider,
    record.model,
    record.usage?.inputTokens ?? null,
    record.usage?.outputTokens ?? null,
    record.usage?.cachedInputTokens ?? null,
    record.cost?.amount ?? null,
    record.cost?.currency ?? null,
    record.category,
    record.summary,
    Date.parse(record.finishedAt) - Date.parse(record.startedAt),
    JSON.stringify(record.tools)
  );
  return inserted.length > 0;
}

/** Deletes a bounded batch of rows older than the retention window, which keeps each org's storage bounded without a cron. */
function pruneExpiredUsage(context: OrgContext, cutoffDay: string): void {
  context.db.run(
    `DELETE FROM usage_records WHERE (user_id, record_id) IN (
       SELECT user_id, record_id FROM usage_records WHERE day < ? LIMIT ?
     )`,
    cutoffDay,
    PRUNE_BATCH_SIZE
  );
}
