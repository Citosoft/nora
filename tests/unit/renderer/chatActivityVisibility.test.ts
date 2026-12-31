import assert from "node:assert/strict";
import test from "node:test";
import { activityClearScope, partitionActivity, withoutClearedActivity } from "@/components/app/logic/chatActivityVisibility";
import type { ChatActivityEvent, ChatActivityKind } from "@/components/app/types/chatActivity.types";

const day = (date: number): string => `2026-11-${String(date).padStart(2, "0")}T10:00:00.000Z`;
const event = (id: string, date: number, kind: ChatActivityKind = "completed"): ChatActivityEvent => ({ id, kind, title: id, createdAt: day(date), threadId: "task" });
const ids = (events: readonly ChatActivityEvent[]): string[] => events.map(({ id }) => id);
const events = [event("new", 20), event("edge", 13), event("old", 12), event("asking", 2, "waiting"), event("oldest", 1)];

test("entries past the age limit are hidden, never outstanding requests", () => {
  const { recent, hidden } = partitionActivity(events, 7, Date.parse(day(20)));
  assert.deepEqual(ids(recent), ["new", "edge", "asking"]);
  assert.deepEqual(ids(hidden), ["old", "oldest"]);
  assert.deepEqual(partitionActivity(events, null, Date.parse(day(30))).hidden, []);
});

test("the clear scope covers hidden entries and leaves outstanding requests out", () => {
  assert.deepEqual(activityClearScope(events), { count: 4, oldest: day(1), newest: day(20) });
  assert.equal(activityClearScope([event("asking", 2, "waiting")]), null);
  assert.equal(activityClearScope([]), null);
});

test("clearing keeps outstanding requests and anything newer than the confirmed scope", () => {
  const scope = activityClearScope(events);
  assert.deepEqual(ids(withoutClearedActivity([event("later", 21), ...events], scope?.newest)), ["later", "asking"]);
  assert.deepEqual(ids(withoutClearedActivity(events, undefined)), ids(events));
});
