import assert from "node:assert/strict";
import test from "node:test";
import { chatActionHistory } from "@/components/app/logic/chatActionHistory";
import type { ToolActivity } from "@shared/types/conversation/contracts.types";

const call: ToolActivity = { id: "1", runId: "a", createdAt: "2026-12-13T20:00:00Z", kind: "tool", label: "list_connectors",
  details: { category: "integration", detail: "nora", input: "private" }, state: "completed", output: "private" };

test("activity combines repeated actions within one turn but preserves retries and other turns", () => {
  const events = chatActionHistory("work", [
    call, { ...call, id: "2", state: "failed" }, { ...call, id: "3", label: "mcp__nora__list_connectors", details: undefined },
    { ...call, id: "4", runId: "b" }, { ...call, id: "5", state: "running" }
  ]);
  assert.deepEqual(events.map(event => [event.title, event.kind]), [
    ["List connectors", "completed"], ["List connectors", "completed"], ["Failed · List connectors", "failed"]
  ]);
  assert.ok(events.every(event => event.threadId === "work"));
  assert.ok(!JSON.stringify(events).includes("private"));
});

test("only Nora's validated activity phrases can expose tool output", () => {
  const report = { ...call, label: "report_activity", output: "Reading email" };
  const events = chatActionHistory("work", [report, { ...report, id: "2", output: "private: https://example.com" },
    { ...report, id: "3", label: "mcp__other__report_activity", details: { category: "integration" }, output: "private" },
    { ...call, id: "4", label: "mcp__accounting__searchInvoices", details: { category: "integration" } },
    { ...call, id: "5", label: "private command", details: { category: "command" } },
    { kind: "reasoning", id: "6", runId: "a", createdAt: call.createdAt, complete: true, text: "private" }
  ]);
  assert.deepEqual(events.map(event => event.title), ["Run a command", "Search invoices", "Report activity", "Reading email"]);
  assert.ok(!JSON.stringify(events).includes("private"));
});

test("a saved model switch uses display names and links back to the work", () => {
  const from = { kind: "claude" as const, model: "sonnet", instanceId: "local", permissionPolicy: "default", reasoning: null };
  const events = chatActionHistory("work", [{ kind: "milestone", id: "switch", runId: "a", createdAt: call.createdAt, text: "old text",
    transition: { from, to: { ...from, kind: "cursor", model: "default[]" } } }]);
  assert.equal(events[0].threadId, "work");
  assert.match(events[0].title, /cursor \/ Auto/);
});

test("the latest action in each turn shows the user's DM once, never its wrapped instruction", () => {
  const events = chatActionHistory("work", [
    { kind: "message", role: "user", id: "user", runId: "a", createdAt: call.createdAt, text: "private context",
      chatText: "Connect Vercel", complete: true },
    call, { ...call, id: "2", label: "add_connector" }
  ]);
  assert.deepEqual(events.map(event => event.detail), ["“Connect Vercel”", undefined]);
  assert.ok(!JSON.stringify(events).includes("private"));
});
