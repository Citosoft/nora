import assert from "node:assert/strict";
import test from "node:test";
import { mapCodexElicitation } from "@main/providers/codex/elicitation";
import type { CodexElicitation } from "@main/types/execution/codex.types";

const base: CodexElicitation = { serverName: "nora", threadId: "thread", turnId: "turn", message: 'Allow the nora MCP server to run tool "add_connector"?', mode: "form",
  requestedSchema: { type: "object", properties: {} } };

test("Codex's tool confirmation becomes a one-click approval that replies accept or decline", () => {
  const mapped = mapCodexElicitation(base, "1");
  assert.ok(mapped && mapped.details.kind === "approval");
  assert.match(mapped.details.title, /add_connector/);
  assert.deepEqual(mapped.toResponse({ kind: "approval", optionId: "accept" }), { action: "accept", content: {} });
  assert.deepEqual(mapped.toResponse({ kind: "approval", optionId: "decline" }), { action: "decline" });
});

test("a server's form becomes questions and a sign-in link becomes a sign-in approval", () => {
  const form = mapCodexElicitation({ ...base, message: "Which repo?", requestedSchema: { type: "object", properties: { repo: { type: "string", title: "Repo" } }, required: ["repo"] } }, "2");
  assert.equal(form?.details.kind, "question");
  assert.deepEqual(form?.toResponse({ kind: "question", answers: { repo: ["nora"] } }), { action: "accept", content: { repo: "nora" } });
  const link = mapCodexElicitation({ ...base, mode: "url", url: "https://example.com/auth", elicitationId: "e1" }, "3");
  assert.equal(link?.details.kind, "approval");
});

test("form modes Nora has no UI for, and links that are not http(s), are not mapped", () => {
  assert.equal(mapCodexElicitation({ ...base, mode: "openai/form" }, "4"), null);
  assert.equal(mapCodexElicitation({ ...base, mode: "url", url: "javascript:alert(1)" }, "5"), null);
  assert.equal(mapCodexElicitation({ ...base, mode: "url" }, "6"), null);
});
