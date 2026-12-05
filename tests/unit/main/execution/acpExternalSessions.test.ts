import assert from "node:assert/strict";
import test from "node:test";
import { normalizeAcpHistory } from "@main/providers/acp/externalSessions";
import type { ExternalSession } from "@shared/types/conversation/externalSessions.types";

test("normalizeAcpHistory projects replayed ACP session updates into turns", () => {
  const session: ExternalSession = {
    origin: "cli",
    id: "sess-1",
    title: "Refactor parser",
    providerKind: "opencode",
    instanceId: "local",
    cwd: "/tmp/repo",
    createdAt: "2026-10-21T10:00:00.000Z",
    updatedAt: "2026-10-21T10:05:00.000Z"
  };

  const transcript = normalizeAcpHistory(session, [
    { sessionUpdate: "user_message_chunk", content: { type: "text", text: "Check tests" } },
    { sessionUpdate: "agent_thought_chunk", content: { type: "text", text: "Running suite" } },
    { sessionUpdate: "tool_call", toolCallId: "t1", title: "Run tests", kind: "execute", status: "in_progress" },
    { sessionUpdate: "tool_call_update", toolCallId: "t1", status: "completed", content: [{ type: "content", content: { type: "text", text: "ok" } }] },
    { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "All tests pass." } }
  ]);

  assert.equal(transcript.turns.length, 1);
  const turn = transcript.turns[0];
  assert.equal(turn.instruction, "Check tests");
  assert.equal(turn.state, "completed");
  assert.deepEqual(turn.items.map((item) => item.kind), ["message", "reasoning", "tool", "message"]);
  assert.ok(turn.items[2].kind === "tool" && turn.items[2].output === "ok" && turn.items[2].state === "completed");
  assert.ok(turn.items[3].kind === "message" && turn.items[3].text === "All tests pass.");
});
