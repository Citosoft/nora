import assert from "node:assert/strict";
import test from "node:test";
import { importedTaskPatch } from "@main/tasks/importedTaskUpdate";
import type { ImportedTaskItem } from "@main/types/tasks/importSources.types";
import type { TaskSource } from "@shared/types/tasks/taskSource.types";

const source: TaskSource = { system: "Linear", externalId: null, url: null, connectorId: "c1", importSourceId: "s1" };
const tracked: TaskSource = { ...source, externalId: "LIN-1", url: "https://linear.app/i/LIN-1" };
const item = (overrides: Partial<ImportedTaskItem> = {}): ImportedTaskItem => ({
  id: "LIN-1", title: "Fix login", details: null, url: "https://linear.app/i/LIN-1", column: null, dueDate: undefined, completed: undefined, ...overrides
});

test("an imported task that matches its item needs no changes", () => {
  assert.equal(importedTaskPatch({ source: tracked, dueDate: "2026-12-10", body: "# Fix login\n\nLocal notes." }, item(), source), null);
});

test("the source wins for title, link and a mapped due date, leaving the body's other text alone", () => {
  const patch = importedTaskPatch({ source: tracked, dueDate: "2026-12-10", body: "# Old\n" },
    item({ title: "Fix login", url: "https://linear.app/i/LIN-1-moved", dueDate: "2026-12-24" }), source);
  assert.deepEqual(patch, { title: "Fix login", dueDate: "2026-12-24", source: { ...tracked, url: "https://linear.app/i/LIN-1-moved" } });
});

test("an unmapped due date is kept, and a mapped null clears it", () => {
  assert.equal(importedTaskPatch({ source: tracked, dueDate: "2026-12-10", body: "# Fix login\n" }, item({ dueDate: undefined }), source), null);
  assert.deepEqual(importedTaskPatch({ source: tracked, dueDate: "2026-12-10", body: "# Fix login\n" }, item({ dueDate: null }), source), { dueDate: null });
});

test("a task created by hand for the item is adopted by the import source", () => {
  const manual: TaskSource = { system: "linear", externalId: "LIN-1", url: null, connectorId: null, importSourceId: null };
  assert.deepEqual(importedTaskPatch({ source: manual, dueDate: null, body: "# Fix login\n" }, item(), source)?.source,
    { system: "linear", externalId: "LIN-1", url: "https://linear.app/i/LIN-1", connectorId: "c1", importSourceId: "s1" });
});
