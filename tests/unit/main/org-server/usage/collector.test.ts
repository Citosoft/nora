import assert from "node:assert/strict";
import test from "node:test";
import { createOrgUsageCollector } from "@main/org-server/usage/collector";
import { enqueueUsage, nextUsageBatch, withinRetention } from "@main/org-server/usage/outbox";
import { buildUsageRecord } from "@main/org-server/usage/record";
import type { JsonFileStore } from "@main/types/jsonFileStore.types";
import type { OrganizationRunResult, OrganizationService } from "@main/types/org-server/service.types";
import type { QueuedUsageRecord, UsageOutboxState } from "@main/types/org-server/usage.types";
import type { OrgAction } from "@shared/types/org-server/actions.types";
import type { OrganizationView } from "@shared/types/org-server/gateway.types";
import { ORG_ID, SERVER, event, orgView, toolItem, usageConversation, usageRun } from "./fixture";

function memoryStore(initial: readonly QueuedUsageRecord[] = []) {
  let state: UsageOutboxState = { version: 1, records: initial };
  const store: JsonFileStore<UsageOutboxState> = { load: async () => state, save: async (value) => { state = value; } };
  return { store, saved: () => state.records };
}

function fakeOrganizations(view: OrganizationView, answer: (action: OrgAction) => OrganizationRunResult) {
  const actions: OrgAction[] = [];
  const service: Pick<OrganizationService, "view" | "run"> = {
    view: () => view,
    run: async (_server, action) => { actions.push(action); return answer(action); }
  };
  return { service, actions };
}

const ok: OrganizationRunResult = { ok: true, value: { accepted: 1, duplicates: 0, rejected: 0 } };

function runTurn(collector: ReturnType<typeof createOrgUsageCollector>, runId = "run-1"): void {
  collector.onEvent(event({ kind: "run", run: usageRun("running", { id: runId }) }));
  collector.onEvent(event({ kind: "item", item: { ...toolItem(`${runId}-t1`, "mcp__gmail__send_email", "integration"), runId } }));
  collector.onEvent(event({ kind: "item", item: { ...toolItem(`${runId}-t1`, "mcp__gmail__send_email", "integration"), runId, state: "failed" } }));
  collector.onEvent(event({ kind: "run", run: usageRun("completed", { id: runId }) }));
}

test("a turn seen running is recorded for the active org and uploaded", async () => {
  const { store, saved } = memoryStore();
  const { service, actions } = fakeOrganizations(orgView(), () => ok);
  const collector = createOrgUsageCollector({ organizations: () => service, conversation: () => usageConversation(), store, now: Date.now,
    onError: (error) => { throw error; }, flushDelayMs: 60_000 });
  await collector.start();
  runTurn(collector);
  // A later update to the same finished run (its review settling) never records it twice.
  collector.onEvent(event({ kind: "run", run: usageRun("completed", { review: "ready" }) }));
  assert.equal(saved().length, 1);
  assert.deepEqual(saved()[0]?.record.tools, [{ name: "gmail.send_email", category: "integration", calls: 1, failed: 1 }]);
  await collector.flush();
  assert.equal(actions.length, 1);
  const [action] = actions;
  assert.ok(action?.kind === "ingest-usage");
  assert.equal(action.orgId, ORG_ID);
  assert.equal(action.input.records.length, 1);
  assert.deepEqual(saved(), [], "uploaded records leave the queue");
  await collector.dispose();
});

test("nothing is collected without an active org, or for runs that finished before this session saw them", async () => {
  const { store, saved } = memoryStore();
  const { service } = fakeOrganizations(orgView(false), () => ok);
  const collector = createOrgUsageCollector({ organizations: () => service, conversation: () => usageConversation(), store, now: Date.now,
    onError: (error) => { throw error; } });
  await collector.start();
  runTurn(collector);
  collector.onOrganizationsChanged(orgView());
  collector.onEvent(event({ kind: "run", run: usageRun("completed", { id: "old-run" }) }));
  assert.deepEqual(saved(), []);
  await collector.dispose();
});

test("records stay queued while the server is unreachable and are dropped once the member has left the org", async () => {
  const { store, saved } = memoryStore();
  let answer: OrganizationRunResult = { ok: false, code: null, message: "offline" };
  const { service, actions } = fakeOrganizations(orgView(), () => answer);
  const collector = createOrgUsageCollector({ organizations: () => service, conversation: () => usageConversation(), store, now: Date.now,
    onError: () => undefined });
  await collector.start();
  runTurn(collector);
  await collector.flush();
  assert.equal(saved().length, 1, "an offline upload keeps the record");
  answer = { ok: false, code: "not-found", message: "Not a member" };
  await collector.flush();
  assert.equal(actions.length, 2);
  assert.deepEqual(saved(), []);
  await collector.dispose();
});

test("queued records from the last session upload on start", async () => {
  const record = buildUsageRecord({ conversation: usageConversation(), run: usageRun("completed", { updatedAt: new Date().toISOString() }), tools: [] });
  assert.ok(record);
  const { store, saved } = memoryStore([{ server: SERVER, orgId: ORG_ID, record }]);
  const { service, actions } = fakeOrganizations(orgView(), () => ok);
  const collector = createOrgUsageCollector({ organizations: () => service, conversation: () => usageConversation(), store, now: Date.now,
    onError: (error) => { throw error; } });
  await collector.start();
  await collector.flush();
  assert.equal(actions.length, 1);
  assert.deepEqual(saved(), []);
  await collector.dispose();
});

test("the queue dedupes, keeps the newest within its limit, drops expired records and batches one org at a time", () => {
  const base = buildUsageRecord({ conversation: usageConversation(), run: usageRun("completed", { updatedAt: "2026-12-11T10:02:00.000Z" }), tools: [] });
  assert.ok(base);
  const entry = (id: string, orgId = ORG_ID, finishedAt = base.finishedAt): QueuedUsageRecord =>
    ({ server: SERVER, orgId, record: { ...base, id: `record-${id}`, finishedAt } });
  const queue = enqueueUsage([entry("a")], [entry("a"), entry("b"), entry("c")], 2);
  assert.deepEqual(queue.map((item) => item.record.id), ["record-b", "record-c"]);
  const now = Date.parse("2026-12-11T12:00:00.000Z");
  assert.deepEqual(withinRetention([entry("old", ORG_ID, "2025-01-01T00:00:00.000Z"), entry("new")], now).map((item) => item.record.id), ["record-new"]);
  assert.deepEqual(nextUsageBatch([entry("x", "org_other123456789"), entry("y"), entry("z", "org_other123456789")]).map((item) => item.record.id),
    ["record-x", "record-z"]);
});
