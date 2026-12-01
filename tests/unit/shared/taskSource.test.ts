import assert from "node:assert/strict";
import test from "node:test";
import { isSameTaskSourceItem, parseTaskDocument, serializeTaskDocument, taskSourceDomain, updateTaskDocument } from "@shared/tasks/taskSource";
import type { TaskSource } from "@shared/types/tasks/taskSource.types";

const linear: TaskSource = { system: "Linear", externalId: "LIN-3", url: "https://linear.app/acme/issue/LIN-3", connectorId: "c1", importSourceId: "s1" };

test("task source frontmatter round-trips and keeps the body separate", () => {
  const content = serializeTaskDocument({ source: linear, dueDate: null, body: "# Ship MCP sync\n\nDirect calls.\n" });
  assert.equal(content, [
    "---",
    "source:",
    "  system: Linear",
    "  external-id: LIN-3",
    "  url: https://linear.app/acme/issue/LIN-3",
    "  connector-id: c1",
    "  import-source-id: s1",
    "---",
    "",
    "# Ship MCP sync",
    "",
    "Direct calls.",
    ""
  ].join("\n"));
  assert.deepEqual(parseTaskDocument(content), { source: linear, dueDate: null, body: "\n# Ship MCP sync\n\nDirect calls.\n" });
});

test("tasks without a source have no frontmatter and parse to a null source", () => {
  assert.equal(serializeTaskDocument({ source: null, dueDate: null, body: "# Plain\n" }), "# Plain\n");
  assert.deepEqual(parseTaskDocument("# Plain\n\n---\n\nNot frontmatter"), { source: null, dueDate: null, body: "# Plain\n\n---\n\nNot frontmatter" });
});

test("hand-edited frontmatter is tolerated: numeric ids, missing fields, other keys, CRLF and invalid YAML", () => {
  assert.deepEqual(parseTaskDocument("---\r\nowner: dana\r\nsource:\r\n  system: GitHub\r\n  external-id: 42\r\n---\r\n# Bug").source,
    { system: "GitHub", externalId: "42", url: null, connectorId: null, importSourceId: null });
  assert.deepEqual(parseTaskDocument("---\nsource: [unclosed\n---\n# Task"), { source: null, dueDate: null, body: "# Task" });
  assert.deepEqual(parseTaskDocument("---\nowner: dana\n---\n# Task"), { source: null, dueDate: null, body: "# Task" });
});

test("external items match on connector when both tasks have one, otherwise on system name", () => {
  assert.equal(isSameTaskSourceItem(linear, { system: "Other", externalId: "LIN-3", connectorId: "c1" }), true);
  assert.equal(isSameTaskSourceItem(linear, { system: "Linear", externalId: "LIN-3", connectorId: "c2" }), false);
  assert.equal(isSameTaskSourceItem({ ...linear, connectorId: null }, { system: " linear ", externalId: "LIN-3", connectorId: "c2" }), true);
  assert.equal(isSameTaskSourceItem(linear, { system: "Linear", externalId: "LIN-4", connectorId: "c1" }), false);
  assert.equal(isSameTaskSourceItem({ ...linear, externalId: null }, { system: "Linear", externalId: null, connectorId: "c1" }), false);
});

test("the source domain comes from http(s) links only", () => {
  assert.equal(taskSourceDomain(linear), "linear.app");
  assert.equal(taskSourceDomain({ ...linear, url: "javascript:alert(1)" }), null);
  assert.equal(taskSourceDomain({ ...linear, url: "not a url" }), null);
  assert.equal(taskSourceDomain({ ...linear, url: null }), null);
});

test("due dates read from frontmatter as calendar dates and are written before the source", () => {
  const content = serializeTaskDocument({ source: linear, dueDate: "2026-12-10", body: "# Ship\n" });
  assert.match(content, /^---\ndue: 2026-12-10\nsource:\n  system: Linear\n/);
  assert.equal(parseTaskDocument(content).dueDate, "2026-12-10");
  assert.equal(parseTaskDocument("---\ndue: 2026-02-30\n---\n# Bad").dueDate, null);
  assert.equal(parseTaskDocument("---\ndue: soon\n---\n# Bad").dueDate, null);
  assert.deepEqual(parseTaskDocument(serializeTaskDocument({ source: null, dueDate: "2026-12-10", body: "# Due\n" })),
    { source: null, dueDate: "2026-12-10", body: "\n# Due\n" });
});

test("updateTaskDocument changes only the patched fields and keeps other frontmatter, comments and the body", () => {
  const original = "---\n# owned by dana\nowner: dana\ndue: 2026-12-10\n---\n\n# Old title\n\nNotes stay.\n";
  const updated = updateTaskDocument(original, { title: "New title", dueDate: "2026-12-24" });
  assert.equal(updated, "---\n# owned by dana\nowner: dana\ndue: 2026-12-24\n---\n\n# New title\n\nNotes stay.\n");
  const cleared = updateTaskDocument(updated, { dueDate: null });
  assert.equal(parseTaskDocument(cleared).dueDate, null);
  assert.match(cleared, /owner: dana/);
  assert.equal(updateTaskDocument(original, {}), original);
});

test("updateTaskDocument adds and removes frontmatter on plain task files", () => {
  const added = updateTaskDocument("# Plain\n\nBody\n", { dueDate: "2026-12-10", source: linear });
  assert.deepEqual(parseTaskDocument(added), { source: linear, dueDate: "2026-12-10", body: "\n# Plain\n\nBody\n" });
  assert.equal(updateTaskDocument(added, { dueDate: null, source: null }), "# Plain\n\nBody\n");
  assert.equal(updateTaskDocument("Body only", { title: "Named" }), "# Named\n\nBody only");
});

test("updateTaskDocument refuses to rewrite frontmatter that is not valid YAML", () => {
  assert.throws(() => updateTaskDocument("---\nsource: [unclosed\n---\n# Task", { dueDate: "2026-12-10" }), /not valid YAML/);
});
