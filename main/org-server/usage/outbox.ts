import path from "node:path";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { usageRecordSchema } from "@shared/org-server/usage";
import { orgIdSchema } from "@shared/org-server/organizations";
import { serverOriginSchema } from "@shared/org-server/serverTokens";
import { ORG_LIMITS } from "@shared/org-server/constants";
import { createJsonFileStore } from "@main/helpers/jsonFileStore";
import type { JsonFileStore } from "@main/types/jsonFileStore.types";
import type { QueuedUsageRecord, UsageOutboxState } from "@main/types/org-server/usage.types";

/** Most records kept while offline; the oldest are dropped first. About two weeks of heavy use. */
export const USAGE_OUTBOX_LIMIT = 5_000;
const DAY_MS = 24 * 60 * 60 * 1000;

const queuedSchema = z.object({ server: serverOriginSchema, orgId: orgIdSchema, record: usageRecordSchema }).strict();

/** Usage records waiting to upload, in `org-usage-outbox.json` under the state directory. */
export function createUsageOutboxStore(directory: string, onReadError: (error: unknown) => void): JsonFileStore<UsageOutboxState> {
  // Entries that no longer parse are dropped one by one rather than discarding the whole queue.
  const schema = z.object({ version: z.literal(1), records: z.array(z.unknown()) }).transform((state): UsageOutboxState => ({
    version: 1,
    records: state.records.flatMap((entry) => { const parsed = queuedSchema.safeParse(entry); return parsed.success ? [parsed.data] : []; })
  }));
  return createJsonFileStore<UsageOutboxState>({
    path: path.join(directory, "org-usage-outbox.json"),
    nextId: randomUUID,
    empty: { version: 1, records: [] },
    normalize: (value) => schema.parse(value),
    onReadError
  });
}

/** Adds records not already queued, keeping the newest within the limit. */
export function enqueueUsage(queue: readonly QueuedUsageRecord[], added: readonly QueuedUsageRecord[], limit = USAGE_OUTBOX_LIMIT): QueuedUsageRecord[] {
  const key = (entry: QueuedUsageRecord): string => `${entry.server}\n${entry.orgId}\n${entry.record.id}`;
  const seen = new Set(queue.map(key));
  const next = [...queue, ...added.filter((entry) => !seen.has(key(entry)) && seen.add(key(entry)))];
  return next.length > limit ? next.slice(next.length - limit) : next;
}

/** Drops records the server would refuse as past retention. */
export function withinRetention(queue: readonly QueuedUsageRecord[], now: number): QueuedUsageRecord[] {
  const cutoff = now - ORG_LIMITS.usageRetentionDays * DAY_MS;
  return queue.filter((entry) => Date.parse(entry.record.finishedAt) >= cutoff);
}

/** The next upload: up to one batch, all for the same org. */
export function nextUsageBatch(queue: readonly QueuedUsageRecord[]): QueuedUsageRecord[] {
  const first = queue[0];
  if (!first) return [];
  return queue.filter((entry) => entry.server === first.server && entry.orgId === first.orgId).slice(0, ORG_LIMITS.usageBatchMaxSize);
}
