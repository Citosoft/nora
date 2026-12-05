import assert from "node:assert/strict";
import test from "node:test";
import { buildThreadRowPresentation } from "@/components/app/logic/thread-workspace/rowPresentation";
import type { ThreadNavigationRow } from "@/components/app/types/thread-workspace/ports.types";

function makeRow(overrides: Partial<ThreadNavigationRow> = {}): ThreadNavigationRow {
  return {
    id: "t1",
    workspaceId: "ws-1",
    title: "Fix sidebar",
    target: { kind: "thread", conversationId: "t1" },
    providerKind: "claude",
    status: "Ready",
    active: false,
    working: false,
    unread: false,
    attention: false,
    pinned: false,
    selected: false,
    hasDraft: false,
    queuedCount: 0,
    updatedAt: "2026-12-04T12:00:00Z",
    ...overrides
  };
}

test("buildThreadRowPresentation formats aria label, linked PR label, and activity date", () => {
  const presentation = buildThreadRowPresentation(
    makeRow({ unread: true, status: "Completed" }),
    { id: "ws-1", name: "Nora" },
    { branch: "fix/sidebar", branchExistsOnRemote: true, state: "open", label: "Open", pullRequestNumber: 42, webUrl: "https://example.com/pr/42" }
  );
  assert.equal(presentation.requestLabel, "PR / MR #42 · Open");
  assert.equal(presentation.ariaLabel, "Open Fix sidebar, workspace Nora, unread completion, PR / MR #42 · Open");
  assert.ok(presentation.activityDate?.startsWith("Last activity "));
  assert.deepEqual(presentation.statusDot, { tone: "primary", pulse: false, label: "Unread completion" });
});

test("buildThreadRowPresentation resolves status dots by priority", () => {
  assert.deepEqual(
    buildThreadRowPresentation(makeRow({ status: "Failed", attention: true }), null, null).statusDot,
    { tone: "destructive", pulse: false, label: "Failed" }
  );
  assert.deepEqual(
    buildThreadRowPresentation(
      makeRow({ status: "Working", working: true, attention: true, waitingOn: { conversationId: "child", name: "Reviewer" } }),
      null,
      null
    ).statusDot,
    { tone: "warning", pulse: false, label: "Reviewer is waiting for you" }
  );
  assert.deepEqual(
    buildThreadRowPresentation(makeRow({ status: "Needs approval", attention: true }), null, null).statusDot,
    { tone: "warning", pulse: false, label: "Needs approval" }
  );
  assert.deepEqual(
    buildThreadRowPresentation(makeRow({ status: "Working", working: true }), null, null).statusDot,
    { tone: "primary", pulse: true, label: "Working" }
  );
  assert.deepEqual(
    buildThreadRowPresentation(makeRow({ status: "Settled", settled: true }), null, null).statusDot,
    { tone: "success", pulse: false, label: "Settled" }
  );
  assert.equal(buildThreadRowPresentation(makeRow(), null, null).statusDot, null);
});
