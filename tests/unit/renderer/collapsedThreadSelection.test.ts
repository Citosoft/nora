import assert from "node:assert/strict";
import test from "node:test";
import { COLLAPSED_THREAD_LIMIT, selectCollapsedThreads } from "@/components/app/logic/thread-workspace/collapsedSelection";
import type { ResumableThreadRow, ThreadListRow } from "@/components/app/types/thread-workspace/list.types";
import type { ThreadNavigationRow } from "@/components/app/types/thread-workspace/ports.types";

function thread(id: string, minutesAgo: number, overrides: Partial<ThreadNavigationRow> = {}): ThreadNavigationRow {
  const updatedAt = new Date(Date.UTC(2026, 11, 4, 12, 0 - minutesAgo)).toISOString();
  return {
    id,
    workspaceId: "ws-1",
    title: id,
    target: { kind: "thread", conversationId: id },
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
    updatedAt,
    ...overrides
  };
}

function externalThread(id: string, minutesAgo: number, overrides: Partial<ResumableThreadRow> = {}): ResumableThreadRow {
  const base = thread(id, minutesAgo);
  return {
    ...base,
    target: {
      kind: "external",
      pending: null,
      disabled: false,
      entry: {
        workspaceId: "ws-1",
        workspaceName: "Nora",
        workspacePath: "/tmp/ws",
        session: {
          origin: "cli",
          id,
          title: id,
          providerKind: "claude",
          instanceId: "claude-default",
          cwd: "/tmp/ws",
          createdAt: base.updatedAt,
          updatedAt: base.updatedAt
        }
      }
    },
    ...overrides
  };
}

test("selectCollapsedThreads prioritizes pinned, then failed/attention/working/unread, then fills remaining slots with recent threads", () => {
  const rows: ThreadListRow[] = [
    thread("idle-1", 1),
    thread("idle-2", 2),
    thread("idle-3", 3),
    thread("idle-4", 4),
    thread("idle-5", 5),
    thread("unread", 10, { unread: true, status: "Completed" }),
    thread("working", 20, { working: true, active: true, status: "Working" }),
    thread("waiting", 30, { attention: true, status: "Needs approval" }),
    thread("failed", 40, { attention: true, status: "Failed" }),
    thread("pin-old", 50, { pinned: true }),
    thread("pin-new", 15, { pinned: true })
  ];

  const selection = selectCollapsedThreads(rows, 8);
  assert.deepEqual(
    selection.sections.map((section) => [section.id, section.rows.map((row) => row.id)]),
    [
      ["pinned", ["pin-new", "pin-old"]],
      ["active", ["failed", "waiting", "working", "unread"]],
      ["recent", ["idle-1", "idle-2"]]
    ]
  );
  assert.equal(selection.visibleCount, 8);
  assert.equal(selection.hiddenCount, 3);
});

test("selectCollapsedThreads keeps all priority threads even when they exceed the limit", () => {
  const rows: ThreadListRow[] = [
    ...Array.from({ length: 5 }, (_, index) => thread(`pin-${index}`, index, { pinned: true })),
    ...Array.from({ length: 5 }, (_, index) => thread(`run-${index}`, index, { working: true, active: true, status: "Working" })),
    thread("idle-1", 1)
  ];

  const selection = selectCollapsedThreads(rows, COLLAPSED_THREAD_LIMIT);
  assert.deepEqual(selection.sections.map((section) => section.id), ["pinned", "active"]);
  assert.equal(selection.visibleCount, 10);
  assert.equal(selection.hiddenCount, 1);
});

test("selectCollapsedThreads skips unimported external sessions and empty drafts unless selected, and always keeps the selected thread", () => {
  const rows: ThreadListRow[] = [
    externalThread("ext-1", 1),
    externalThread("ext-2", 2),
    thread("empty-draft", 3, { target: { kind: "draft", documentId: "d1" }, hasDraft: false, status: "Draft" }),
    thread("filled-draft", 4, { target: { kind: "draft", documentId: "d2" }, hasDraft: true, status: "Draft" }),
    thread("idle-1", 5),
    thread("idle-2", 6),
    thread("idle-3", 7),
    thread("idle-4", 8),
    thread("older-selected", 99, { selected: true })
  ];

  const selection = selectCollapsedThreads(rows, 4);
  assert.deepEqual(
    selection.sections.map((section) => [section.id, section.rows.map((row) => row.id)]),
    [["recent", ["filled-draft", "idle-1", "idle-2", "older-selected"]]]
  );
  assert.equal(selection.visibleCount, 4);
  assert.equal(selection.hiddenCount, 5);
});
