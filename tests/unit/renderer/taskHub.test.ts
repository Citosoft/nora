import assert from "node:assert/strict";
import test from "node:test";
import { buildTaskHubModel, buildTaskHubStats } from "@/components/app/logic/tasks/taskHub";
import { taskThreadKey } from "@/components/app/logic/taskThreads";
import type { ActiveTaskThread } from "@/components/app/types/taskThreads.types";
import type { WorkspaceTaskBoard, WorkspaceTaskSummary } from "@shared/appTypes";

const NOW = Date.parse("2026-11-30T12:00:00Z");
const DAY = 24 * 60 * 60 * 1000;

function makeTask(overrides: Partial<WorkspaceTaskSummary> & { path: string; title: string }): WorkspaceTaskSummary {
  return {
    completed: false,
    updatedAt: new Date(NOW - 2 * DAY).toISOString(),
    source: null,
    dueDate: null,
    ...overrides
  };
}

const BOARD: WorkspaceTaskBoard = {
  version: 1,
  sections: [
    { id: "backlog", title: "Backlog" },
    { id: "doing", title: "In progress" }
  ],
  taskPositions: {
    ".nora/tasks/active.md": { sectionId: "doing", order: 0 },
    ".nora/tasks/next.md": { sectionId: "backlog", order: 0 },
    ".nora/tasks/stale.md": { sectionId: "backlog", order: 1 },
    ".nora/tasks/completed/done.md": { sectionId: "doing", order: 1 }
  }
};

test("buildTaskHubModel partitions in-progress, up-next, stale, and completed tasks with section counts", () => {
  const activeTask = makeTask({ path: ".nora/tasks/active.md", title: "Ship hub" });
  const nextTask = makeTask({ path: ".nora/tasks/next.md", title: "Polish shortcuts", updatedAt: new Date(NOW - 3 * DAY).toISOString() });
  const staleTask = makeTask({ path: ".nora/tasks/stale.md", title: "Old cleanup", updatedAt: new Date(NOW - 21 * DAY).toISOString() });
  const doneTask = makeTask({ path: ".nora/tasks/completed/done.md", title: "Fix tabs", completed: true, updatedAt: new Date(NOW - DAY).toISOString() });

  const activeThreads = new Map<string, ActiveTaskThread>([
    [
      taskThreadKey("p1", activeTask.path),
      {
        id: "c1",
        title: "Ship hub",
        providerKind: "codex",
        connection: "subscription",
        model: "gpt-5",
        waiting: false,
        updatedAt: new Date(NOW).toISOString()
      }
    ]
  ]);

  const model = buildTaskHubModel({
    projectId: "p1",
    tasks: [activeTask, nextTask, staleTask, doneTask],
    board: BOARD,
    activeTaskThreads: activeThreads,
    nowMs: NOW
  });

  assert.deepEqual(model.stats, {
    total: 4,
    openCount: 3,
    inProgressCount: 1,
    completedCount: 1,
    completionPercent: 25,
    recentCount: 2,
    staleCount: 1,
    overdueCount: 0
  });
  assert.deepEqual(model.inProgressItems.map((i) => i.task.path), [".nora/tasks/active.md"]);
  assert.equal(model.inProgressItems[0]?.sectionTitle, "In progress");
  assert.equal(model.inProgressItems[0]?.activeThread?.id, "c1");
  assert.deepEqual(model.upNextItems.map((i) => i.task.path), [".nora/tasks/next.md"]);
  assert.deepEqual(model.staleItems.map((i) => i.task.path), [".nora/tasks/stale.md"]);
  assert.deepEqual(model.recentlyCompletedItems.map((i) => i.task.path), [".nora/tasks/completed/done.md"]);
  assert.deepEqual(model.bySection, [
    { key: "backlog", label: "Backlog", count: 2 },
    { key: "doing", label: "In progress", count: 1 }
  ]);

  const stats = buildTaskHubStats(model);
  assert.deepEqual(stats.map((s) => [s.id, s.value, s.tone]), [
    ["open", 3, undefined],
    ["in-progress", 1, undefined],
    ["completed", 1, undefined],
    ["stale", 1, "attention"]
  ]);
  assert.equal(stats[2]?.hint, "25% complete");
});

test("buildTaskHubStats shows recent activity when no tasks are stale", () => {
  const model = buildTaskHubModel({
    projectId: "p1",
    tasks: [makeTask({ path: ".nora/tasks/next.md", title: "Fresh task" })],
    board: BOARD,
    activeTaskThreads: new Map(),
    nowMs: NOW
  });

  const fourth = buildTaskHubStats(model)[3];
  assert.deepEqual([fourth?.id, fourth?.value, fourth?.tone], ["recent", 1, undefined]);
});

test("buildTaskHubModel lists overdue and due-this-week open tasks soonest first and flags overdue ones", () => {
  const overdue = makeTask({ path: ".nora/tasks/next.md", title: "Renew certs", dueDate: "2026-11-20" });
  const soon = makeTask({ path: ".nora/tasks/active.md", title: "Ship hub", dueDate: "2026-12-03" });
  const later = makeTask({ path: ".nora/tasks/stale.md", title: "Plan Q2", dueDate: "2027-01-30" });
  const doneOverdue = makeTask({ path: ".nora/tasks/completed/done.md", title: "Fix tabs", completed: true, dueDate: "2026-11-01" });
  const model = buildTaskHubModel({ projectId: "p1", tasks: [later, soon, doneOverdue, overdue], board: BOARD, activeTaskThreads: new Map(), nowMs: NOW });
  assert.deepEqual(model.dueSoonItems.map((item) => item.task.title), ["Renew certs", "Ship hub"]);
  assert.equal(model.stats.overdueCount, 1);
  const overdueStat = buildTaskHubStats(model).find((stat) => stat.id === "overdue");
  assert.equal(overdueStat?.value, 1);
  assert.equal(overdueStat?.tone, "attention");
});
