import assert from "node:assert/strict";
import test from "node:test";
import {
  ALL_TASK_SOURCES,
  decodeTaskSourceFilter,
  encodeTaskSourceFilter,
  resolveTaskSourceFilter,
  summarizeTaskSourceSystems
} from "@/components/app/logic/tasks/taskSources";
import type { WorkspaceTaskSummary } from "@shared/appTypes";

const task = (path: string, system: string | null): WorkspaceTaskSummary => ({
  path, title: path, updatedAt: null, completed: false,
  source: system ? { system, externalId: path, url: null, connectorId: null, importSourceId: null } : null,
  dueDate: null
});

test("source systems are counted case-insensitively, most tasks first, ignoring Nora-created tasks", () => {
  const systems = summarizeTaskSourceSystems([task("a", "Linear"), task("b", "Jira"), task("c", "linear"), task("d", null)]);
  assert.deepEqual(systems, [{ system: "Linear", count: 2 }, { system: "Jira", count: 1 }]);
});

test("a system filter falls back to all sources once no task comes from that system", () => {
  const systems = summarizeTaskSourceSystems([task("a", "Linear")]);
  assert.deepEqual(resolveTaskSourceFilter({ kind: "system", system: "linear" }, systems), { kind: "system", system: "linear" });
  assert.deepEqual(resolveTaskSourceFilter({ kind: "system", system: "Jira" }, systems), ALL_TASK_SOURCES);
  assert.deepEqual(resolveTaskSourceFilter({ kind: "nora" }, systems), { kind: "nora" });
});

test("filters survive the select's string encoding, including systems named like the fixed options", () => {
  for (const filter of [ALL_TASK_SOURCES, { kind: "nora" } as const, { kind: "system", system: "nora" } as const, { kind: "system", system: "all" } as const]) {
    assert.deepEqual(decodeTaskSourceFilter(encodeTaskSourceFilter(filter)), filter);
  }
});
