import { ORG_LIMITS } from "@shared/org-server/constants";
import { usageRecordSchema } from "@shared/org-server/usage";
import type { ConversationEvent, ConversationRun } from "@shared/types/conversation/contracts.types";
import type { OrgServerErrorCode } from "@shared/types/org-server/activity.types";
import type { UsageTool } from "@shared/types/org-server/usage.types";
import type { ActiveOrgRef } from "@main/types/org-server/activeOrg.types";
import type { OrgUsageCollector, OrgUsageCollectorOptions, QueuedUsageRecord, UsageToolIdentity } from "@main/types/org-server/usage.types";
import { activeOrgFromView } from "../activeOrg";
import { enqueueUsage, nextUsageBatch, withinRetention } from "./outbox";
import { buildUsageRecord } from "./record";
import { usageToolIdentity } from "./toolIdentity";

const DEFAULT_FLUSH_DELAY_MS = 60_000;
const MAX_RETRY_DELAY_MS = 30 * 60_000;
/** The server will never accept these records (the member left, the org is gone, or the data is invalid). */
const DROP_CODES: ReadonlySet<OrgServerErrorCode | null> = new Set(["forbidden", "not-found", "invalid"]);

const isSettled = (state: ConversationRun["state"]): boolean => state === "completed" || state === "failed" || state === "interrupted";
const queueKey = (entry: QueuedUsageRecord): string => `${entry.server}\n${entry.orgId}\n${entry.record.id}`;

function toolTotals(calls: ReadonlyMap<string, { identity: UsageToolIdentity; failed: boolean }>): UsageTool[] {
  const totals = new Map<string, UsageTool>();
  for (const { identity, failed } of calls.values()) {
    const current = totals.get(identity.name) ?? { ...identity, calls: 0, failed: 0 };
    totals.set(identity.name, { ...current, calls: current.calls + 1, failed: current.failed + (failed ? 1 : 0) });
  }
  return [...totals.values()];
}

/**
 * Turns finished turns into org usage records for the session's active org, queues them on disk and uploads them in
 * batches. Nothing is collected while no org is active. A turn is recorded only when this session saw it running, so
 * later updates to old runs (reviews, renames) never produce records.
 */
export function createOrgUsageCollector(options: OrgUsageCollectorOptions): OrgUsageCollector {
  const flushDelayMs = options.flushDelayMs ?? DEFAULT_FLUSH_DELAY_MS;
  let queue: QueuedUsageRecord[] = [];
  let target: ActiveOrgRef | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let flushing: Promise<void> | null = null;
  let retryDelayMs = flushDelayMs;
  let disposed = false;
  const running = new Set<string>();
  const toolCalls = new Map<string, Map<string, { identity: UsageToolIdentity; failed: boolean }>>();

  const persist = (): Promise<void> => options.store.save({ version: 1, records: queue }).catch(options.onError);

  const schedule = (delayMs: number): void => {
    if (disposed || !queue.length) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => { timer = null; void flush(); }, delayMs);
    timer.unref?.();
  };

  const onRun = (run: ConversationRun): void => {
    if (!isSettled(run.state)) { running.add(run.id); return; }
    const calls = toolCalls.get(run.id);
    toolCalls.delete(run.id);
    if (!running.delete(run.id) || !target) return;
    const conversation = options.conversation(run.conversationId);
    if (!conversation) return;
    const built = buildUsageRecord({ conversation, run, tools: calls ? toolTotals(calls) : [] });
    const parsed = built ? usageRecordSchema.safeParse(built) : null;
    if (!parsed?.success) {
      if (parsed) options.onError(parsed.error);
      return;
    }
    queue = enqueueUsage(queue, [{ server: target.server, orgId: target.orgId, record: parsed.data }]);
    void persist();
    schedule(nextUsageBatch(queue).length >= ORG_LIMITS.usageBatchMaxSize ? 0 : flushDelayMs);
  };

  async function uploadQueued(): Promise<void> {
    queue = withinRetention(queue, options.now());
    for (;;) {
      const batch = nextUsageBatch(queue);
      const service = options.organizations();
      const first = batch[0];
      if (!first || !service || disposed) return;
      const result = await service.run(first.server, { kind: "ingest-usage", orgId: first.orgId, input: { records: batch.map((entry) => entry.record) } });
      if (!result.ok && !DROP_CODES.has(result.code)) {
        retryDelayMs = Math.min(retryDelayMs * 2, MAX_RETRY_DELAY_MS);
        schedule(retryDelayMs);
        return;
      }
      if (!result.ok && result.code === "invalid") options.onError(new Error(`Usage records were refused: ${result.message}`));
      const sent = new Set(batch.map(queueKey));
      queue = queue.filter((entry) => !sent.has(queueKey(entry)));
      retryDelayMs = flushDelayMs;
    }
  }

  function flush(): Promise<void> {
    flushing ??= uploadQueued().catch(options.onError).then(persist).finally(() => { flushing = null; });
    return flushing;
  }

  return {
    async start() {
      const stored = await options.store.load();
      queue = enqueueUsage(stored.records, queue);
      target ??= activeOrgFromView(options.organizations()?.view() ?? null);
      schedule(0);
    },
    onEvent(event: ConversationEvent) {
      const { payload } = event;
      switch (payload.kind) {
        case "run": onRun(payload.run); return;
        case "remove-run": running.delete(payload.runId); toolCalls.delete(payload.runId); return;
        case "item": {
          const { item } = payload;
          if (item.kind !== "tool" || !running.has(item.runId)) return;
          const calls = toolCalls.get(item.runId) ?? new Map();
          calls.set(item.id, { identity: usageToolIdentity(item), failed: item.state === "failed" });
          toolCalls.set(item.runId, calls);
          return;
        }
        case "conversation": case "request": case "background-tasks": return;
      }
    },
    onOrganizationsChanged(view) {
      target = activeOrgFromView(view);
      if (target) schedule(0);
    },
    flush,
    async dispose() {
      disposed = true;
      if (timer) clearTimeout(timer);
      await flushing;
      await persist();
    }
  };
}
