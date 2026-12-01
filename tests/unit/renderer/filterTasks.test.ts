import assert from "node:assert/strict";
import test from "node:test";
import { filterTasks } from "@/components/app/logic/filterTasks";
import { ALL_TASK_SOURCES } from "@/components/app/logic/tasks/taskSources";
import type { WorkspaceTaskSummary } from "@shared/appTypes";

const tasks: WorkspaceTaskSummary[] = [
  {
    title: "Ship search",
    path: ".nora/tasks/search.md",
    completed: false,
    updatedAt: null,
    source: null,
    dueDate: null
  },
  {
    title: "Fix login",
    path: ".nora/tasks/auth.md",
    completed: true,
    updatedAt: null,
    source: null,
    dueDate: null
  },
  {
    title: "Write docs",
    path: ".nora/tasks/docs.md",
    completed: false,
    updatedAt: null,
    source: null,
    dueDate: null
  }
];

test("task status filters separate open and completed tasks without changing the source", () => {
  assert.deepEqual(filterTasks(tasks, "", "open", ALL_TASK_SOURCES), [tasks[0], tasks[2]]);
  assert.deepEqual(filterTasks(tasks, "", "completed", ALL_TASK_SOURCES), [tasks[1]]);
  assert.deepEqual(filterTasks(tasks, "", "all", ALL_TASK_SOURCES), tasks);
  assert.equal(tasks.length, 3);
});

test("task search matches trimmed titles and paths regardless of case, within the chosen status", () => {
  assert.deepEqual(filterTasks(tasks, " SHIP ", "open", ALL_TASK_SOURCES), [tasks[0]]);
  assert.deepEqual(filterTasks(tasks, "AUTH.md", "all", ALL_TASK_SOURCES), [tasks[1]]);
  assert.deepEqual(filterTasks(tasks, "auth", "open", ALL_TASK_SOURCES), []);
  assert.deepEqual(filterTasks(tasks, "   ", "completed", ALL_TASK_SOURCES), [tasks[1]]);
  assert.deepEqual(filterTasks([], "search", "all", ALL_TASK_SOURCES), []);
});

test("filterTasks filters by source and matches the source system and external id in search", () => {
  const imported: WorkspaceTaskSummary = {
    title: "Ship MCP sync",
    path: ".nora/tasks/mcp.md",
    completed: false,
    updatedAt: null,
    source: { system: "Linear", externalId: "LIN-3", url: null, connectorId: "c1", importSourceId: "s1" },
    dueDate: null
  };
  const all = [...tasks, imported];
  assert.deepEqual(filterTasks(all, "", "all", { kind: "system", system: "linear" }), [imported]);
  assert.deepEqual(filterTasks(all, "", "open", { kind: "nora" }), [tasks[0], tasks[2]]);
  assert.deepEqual(filterTasks(all, "lin-3", "all", ALL_TASK_SOURCES), [imported]);
  assert.deepEqual(filterTasks(all, "linear", "all", ALL_TASK_SOURCES), [imported]);
});
