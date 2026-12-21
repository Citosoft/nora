import { buildNeedsYou, inboxItemsForWorkspace, NEEDS_YOU_LIMIT } from "@/components/app/logic/work-home/needsYou";
import type { InboxItem } from "@shared/types/inbox/inbox.types";
import type { ThreadNavigationRow } from "@/components/app/types/thread-workspace/ports.types";
import assert from "node:assert/strict";
import test from "node:test";

const NOW = "2026-12-14T09:00:00.000Z";
const base = { workspaceId: null, readAt: null, snoozedUntil: null };
const workflow = (id: string, occurredAt: string, extra: Partial<InboxItem> = {}) => ({ ...base, id, kind: "workflow", occurredAt, projectId: "p1", runId: id, workflowName: "Weekly report", objective: "Write the report", status: "paused", stopReason: null, ...extra }) as InboxItem;
const connector = (id: string, occurredAt: string) => ({ ...base, id, kind: "connector", occurredAt, connectorId: "c1", name: "HubSpot" }) as InboxItem;
const approval = (id: string, occurredAt: string) => ({ ...base, id, kind: "org-approval", occurredAt, title: "Approve report" }) as unknown as InboxItem;
const outcome = (id: string) => ({ ...base, id, kind: "outcome", occurredAt: NOW }) as unknown as InboxItem;
const request = (id: string) => ({ ...base, id, kind: "request", occurredAt: NOW }) as unknown as InboxItem;
const thread = (id: string, updatedAt: string, waiting = false) => ({ id, title: `Thread ${id}`, updatedAt, target: { kind: "thread", conversationId: id }, waitingOn: waiting ? { conversationId: "w", name: "Research bot" } : null }) as unknown as ThreadNavigationRow;

test("buildNeedsYou makes plain-language cards, oldest first", () => {
  const model = buildNeedsYou([connector("b", "2026-12-14T08:00:00.000Z"), workflow("a", "2026-12-13T08:00:00.000Z")], [thread("t", "2026-12-14T07:00:00.000Z", true)], NOW);
  assert.deepEqual(model.cards.map((card) => card.id), ["a", "thread:t", "b"]);
  assert.equal(model.cards[0].title, "Weekly report is waiting for you");
  assert.equal(model.cards[1].detail, "Research bot is waiting for your answer");
  assert.equal(model.cards[2].title, "Sign in to HubSpot");
});

test("buildNeedsYou leaves out updates, snoozed items and waiting requests, which are answered inline", () => {
  const snoozed = workflow("s", "2026-12-14T08:00:00.000Z", { snoozedUntil: "2026-12-15T00:00:00.000Z" });
  const model = buildNeedsYou([outcome("o"), request("r"), snoozed, workflow("done", NOW, { status: "completed" })], [], NOW);
  assert.deepEqual(model.cards.map((card) => card.id), []);
});

test("buildNeedsYou keeps approvals apart and caps the total, counting what stays in the Inbox", () => {
  const items = [approval("x1", "2026-12-14T01:00:00.000Z"), approval("x2", "2026-12-14T02:00:00.000Z"),
    ...Array.from({ length: 6 }, (_, index) => connector(`c${index}`, `2026-12-14T0${index + 3}:00:00.000Z`))];
  const model = buildNeedsYou(items, [], NOW);
  assert.equal(model.approvals.length, 2);
  assert.equal(model.cards.length, NEEDS_YOU_LIMIT - 2);
  assert.equal(model.hidden, 3);
});

test("inboxItemsForWorkspace keeps that workspace's items and those tied to none", () => {
  const mine = workflow("mine", NOW, { workspaceId: "w1" });
  const other = workflow("other", NOW, { workspaceId: "w2" });
  assert.deepEqual(inboxItemsForWorkspace([mine, other, connector("c", NOW)], "w1").map((item) => item.id), ["mine", "c"]);
});
