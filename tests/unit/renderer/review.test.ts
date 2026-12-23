import test from "node:test";
import assert from "node:assert/strict";
import {
  focusMailReplyPrompt,
  focusMutePattern,
  focusSnoozeTimestamp,
  focusTaskContext,
  focusThreadDraftPrompt,
  groupFocusBuckets,
  reviewSources,
  suggestedItems
} from "@/components/app/logic/workspace-home/review";
import { homeRequestSchema } from "@shared/focus/home";

test("Home review includes deadlines and upcoming events, excludes completed tasks and only opens current targets", () => {
  const at = "2026-12-14T09:00:00Z";
  const task = { title: "Renew contract", source: null, path: "local-path", dueDate: "2026-12-15", updatedAt: at, completed: false };
  const data = reviewSources([], { work: { tasks: [task, { ...task, path: "done", completed: true }], isLoading: false, errorMessage: null } },
    [{ kind: "event", key: "event:one", at, inProgress: false, event: { id: "one", start: at, end: at, allDay: false, title: "Renewal meeting" } }], new Map());
  const inputs = homeRequestSchema.parse({ items: data.inputs, forge: {} }).items;
  assert.deepEqual(inputs.map((item) => item.kind), ["event", "task"]);
  assert.match(inputs[1].detail, /2026-12-15/);
  const action = { kind: "home" as const, key: "k1", bucket: "top" as const, title: "Review the renewal", summary: "Discuss terms before signing.", id: "a", ref: inputs[1].ref };
  const result = suggestedItems({ status: "ready", actions: [action, { ...action, ref: "expired" }] }, data.sources);
  assert.equal(result.length, 1);
  assert.equal(result[0].title, action.title);
  assert.equal(result[0].bucket, "top");
  assert.equal(result[0].workspaceId, "work");
  assert.deepEqual(result[0].target, { kind: "task", projectId: "work", path: task.path });
});

test("mail and external suggestions carry matched workspace, buckets, and draft/reply/task/snooze helpers", () => {
  const items = suggestedItems({
    status: "ready",
    actions: [
      {
        kind: "mail", id: "m", key: "mk", bucket: "action", title: "Reply to Jo", summary: "Confirm tomorrow’s meeting.", account: "Personal",
        sender: "Jo", subject: "Meeting", previewOnly: true, receivedAt: "2026-12-14T09:00:00Z", url: null, workspaceId: "ws-1"
      },
      {
        kind: "external", id: "e", key: "ek", bucket: "waiting", category: "pr", title: "PR #42 awaiting review", summary: "Open for 2 days.",
        source: "citosoft/nora · dan", at: "2026-12-14T09:00:00Z", url: "https://github.com/citosoft/nora/pull/42", workspaceId: "ws-1"
      }
    ]
  }, new Map());
  const [mailItem, prItem] = items;
  assert.equal(mailItem.source, "Personal preview · Jo");
  assert.equal(mailItem.workspaceId, "ws-1");
  assert.deepEqual(mailItem.target, { kind: "mail", url: null, lookup: "Meeting" });
  assert.equal(
    focusThreadDraftPrompt(mailItem),
    "Reply to Jo\n\nConfirm tomorrow’s meeting.\n\nEmail: Meeting · Personal preview · Jo"
  );
  assert.match(focusMailReplyPrompt(mailItem), /Draft a concise email reply/);
  assert.match(focusTaskContext(mailItem), /Reply to Jo/);
  assert.match(focusMutePattern(mailItem), /Personal preview · Jo: Reply to Jo/);

  assert.equal(prItem.bucket, "waiting");
  assert.match(focusThreadDraftPrompt(prItem), /^Follow up: PR #42 awaiting review/);

  const grouped = groupFocusBuckets(items);
  assert.equal(grouped.action.length, 1);
  assert.equal(grouped.waiting.length, 1);

  const now = Date.parse("2026-12-14T10:00:00Z");
  assert.equal(focusSnoozeTimestamp("later", now), now + 3 * 60 * 60 * 1000);
  assert.ok(focusSnoozeTimestamp("tomorrow", now) > now);
  assert.ok(focusSnoozeTimestamp("next-week", now) > focusSnoozeTimestamp("tomorrow", now));
});
