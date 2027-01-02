import assert from "node:assert/strict";
import test from "node:test";
import { chatActivityLabel } from "@shared/conversations/chatActivity";
import type { ConversationRun, ToolActivity } from "@shared/types/conversation/contracts.types";

const createdAt = "2026-11-10T10:00:00.000Z";
const run: ConversationRun = { id: "run", conversationId: "thread", instruction: "Work", state: "running",
  attemptId: "attempt", nativeTurnId: null, createdAt, updatedAt: createdAt, failure: null, usage: null, review: "pending" };
const tool: ToolActivity = { id: "call", runId: run.id, createdAt, kind: "tool", label: "list_connectors",
  details: { category: "integration", detail: "nora" }, state: "running", output: "" };

const report: ToolActivity = { ...tool, id: "status", label: "report_activity", state: "completed", output: "Reading email" };

test("chat uses the bot's latest description across unfamiliar connector calls", () => {
  const call = { ...tool, label: "unknown_action", details: { category: "integration", detail: "custom", input: "private" } } as const;
  assert.equal(chatActivityLabel(run, [report, call]), "Reading email…");
  const next = { ...report, id: "next", label: "mcp__nora__report_activity", details: undefined, output: "Composing a reply" };
  assert.equal(chatActivityLabel(run, [report, call, next]), "Composing a reply…");
  assert.equal(chatActivityLabel(run, [call]), null);
});

test("unrelated tool output, invalid reports and stale runs never become chat descriptions", () => {
  const other = { ...report, details: { category: "integration", detail: "other" } } as const;
  for (const item of [other, { ...report, output: "https://private.example" }, { ...report, output: "a".repeat(81) }]) {
    assert.equal(chatActivityLabel(run, [item]), null);
  }
  assert.equal(chatActivityLabel(run, [{ ...report, state: "failed" }]), null);
  assert.equal(chatActivityLabel({ ...run, state: "awaiting-approval" }, [report]), null);
  assert.equal(chatActivityLabel({ ...run, id: "new" }, [report]), null);
  assert.equal(chatActivityLabel(undefined, [report]), null);
});

test("without a report, use safe activity categories even for parallel work", () => {
  const command: ToolActivity = { ...tool, label: "private", details: { category: "command" } };
  assert.equal(chatActivityLabel(run, [command, { ...tool, id: "second", state: "completed" }]), "Running a command…");
});
