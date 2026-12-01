import assert from "node:assert/strict";
import test, { after } from "node:test";
import type { SessionUpdate, ToolCall, ToolCallUpdate } from "@agentclientprotocol/sdk";
import { awaitAcpBackgroundContinuation, extractAcpContinuation, isReplayedToolRunning, replayedToolHasOutput } from "@main/providers/acp/backgroundContinuation";
import { isAcpDaemonTool } from "@main/providers/acp/normalize";

// The continuation's poll timer is unref'd so it never keeps the app alive; with only that pending, Node 22's test
// runner sees the event loop drain mid-poll and cancels the test. Hold the loop open while the tests run.
const keepAlive = setInterval(() => undefined, 60_000);
after(() => clearInterval(keepAlive));

test("replayedToolHasOutput and isReplayedToolRunning distinguish active Antigravity replays from settled tools", () => {
  const agyRunning: ToolCall = {
    toolCallId: "t1",
    title: "npm test",
    kind: "execute",
    status: "failed",
    content: [{ type: "content", content: { type: "text", text: "" } }],
    rawOutput: { output: "" }
  };
  assert.equal(replayedToolHasOutput(agyRunning), false);
  assert.equal(isReplayedToolRunning(agyRunning), true);

  const agyCompletedNonZero: ToolCall = {
    toolCallId: "t1",
    title: "npm test",
    kind: "execute",
    status: "completed",
    content: [{ type: "content", content: { type: "text", text: "Command exited with code 2." } }],
    rawOutput: { output: "Command exited with code 2." }
  };
  assert.equal(replayedToolHasOutput(agyCompletedNonZero), true);
  assert.equal(isReplayedToolRunning(agyCompletedNonZero), false);

  const genuineFailure: ToolCall = {
    toolCallId: "t2",
    title: "read file",
    kind: "read",
    status: "failed",
    content: [{ type: "content", content: { type: "text", text: "ENOENT: no such file" } }]
  };
  assert.equal(replayedToolHasOutput(genuineFailure), true);
  assert.equal(isReplayedToolRunning(genuineFailure), false);

  const standardRunning: ToolCall = { toolCallId: "t3", title: "build", kind: "execute", status: "in_progress" };
  assert.equal(isReplayedToolRunning(standardRunning), true);

  const completedEmpty: ToolCall = { toolCallId: "t4", title: "mkdir", kind: "execute", status: "completed", rawOutput: { output: "" } };
  assert.equal(isReplayedToolRunning(completedEmpty), false);

  const diffTool: ToolCall = { toolCallId: "t5", title: "edit", kind: "edit", status: "failed",
    content: [{ type: "diff", path: "a.ts", oldText: "a", newText: "b" }] };
  assert.equal(replayedToolHasOutput(diffTool), true);
  assert.equal(isReplayedToolRunning(diffTool), false);
});

test("isAcpDaemonTool detects explicit daemon flags without false positives", () => {
  assert.equal(isAcpDaemonTool({ toolCallId: "t1", rawInput: { CommandLine: "npm run dev", IsDaemon: true } }), true);
  assert.equal(isAcpDaemonTool({ toolCallId: "t2", rawInput: { CommandLine: "npm run dev", isDaemon: true } }), true);
  assert.equal(isAcpDaemonTool({ toolCallId: "t3", rawInput: { CommandLine: "npm test", IsDaemon: false } }), false);
  assert.equal(isAcpDaemonTool({ toolCallId: "t4", rawInput: { CommandLine: "npm test" } }), false);
  assert.equal(isAcpDaemonTool({ toolCallId: "t5" }), false);
});

test("extractAcpContinuation ignores prior turns and pre-end_turn messages, returning only new continuation output", () => {
  const replayed: SessionUpdate[] = [
    { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "Earlier turn answer" } },
    { sessionUpdate: "tool_call", toolCallId: "old-tool", title: "git status", kind: "execute", status: "completed" },
    { sessionUpdate: "tool_call", toolCallId: "call_1", title: "npm test", kind: "execute", status: "completed",
      content: [{ type: "content", content: { type: "text", text: "1 test failed" } }] },
    { sessionUpdate: "tool_call", toolCallId: "call_fast", title: "read file", kind: "read", status: "completed" },
    { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "I'm running the tests now." } },
    { sessionUpdate: "agent_thought_chunk", content: { type: "text", text: "Fixing the failing test." } },
    { sessionUpdate: "tool_call", toolCallId: "call_2", title: "edit test", kind: "edit", status: "in_progress" },
    { sessionUpdate: "tool_call_update", toolCallId: "call_2", status: "completed",
      content: [{ type: "diff", path: "a.test.ts", oldText: "1", newText: "2" }] },
    { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "Fixed " } },
    { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "and verified." } }
  ];

  const snapshot = extractAcpContinuation(
    replayed,
    ["call_1"],
    new Set(["call_1", "call_fast"]),
    [{ kind: "tool", toolCallId: "call_fast" }, { kind: "message", text: "I'm running the tests now." }]
  );

  assert.equal(snapshot.anchorFound, true);
  assert.equal(snapshot.hasRunningTools, false);
  assert.equal(snapshot.anchorSettled, true);
  assert.equal(snapshot.anchorTools.length, 1);
  assert.equal(snapshot.anchorTools[0].toolCallId, "call_1");
  assert.equal(snapshot.anchorTools[0].running, false);
  assert.deepEqual(snapshot.tail.map((entry) => entry.kind), ["reasoning", "tool", "message"]);
  assert.equal(snapshot.tail[0].kind === "reasoning" && snapshot.tail[0].text, "Fixing the failing test.");
  assert.equal(snapshot.tail[1].kind === "tool" && snapshot.tail[1].tool.toolCallId, "call_2");
  assert.equal(snapshot.tail[1].kind === "tool" && snapshot.tail[1].tool.running, false);
  assert.equal(snapshot.tail[2].kind === "message" && snapshot.tail[2].text, "Fixed and verified.");
});

test("extractAcpContinuation extracts only the new suffix when replay merges pre- and post-end_turn message text", () => {
  const replayed: SessionUpdate[] = [
    { sessionUpdate: "tool_call", toolCallId: "call_1", title: "npm test", kind: "execute", status: "completed",
      content: [{ type: "content", content: { type: "text", text: "ok" } }] },
    { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "Running tests.\n\nAll tests passed." } }
  ];

  const snapshot = extractAcpContinuation(replayed, ["call_1"], new Set(["call_1"]), [{ kind: "message", text: "Running tests." }]);
  assert.equal(snapshot.tail.length, 1);
  assert.equal(snapshot.tail[0].kind, "message");
  if (snapshot.tail[0].kind === "message") assert.equal(snapshot.tail[0].text.trim(), "All tests passed.");
});

test("awaitAcpBackgroundContinuation polls across a multi-step continuation and settles once the final message is quiet", async () => {
  const polls: SessionUpdate[][] = [
    // Poll 1: anchor still running (Antigravity empty-failed replay)
    [
      { sessionUpdate: "tool_call", toolCallId: "call_1", title: "npm test", kind: "execute", status: "failed",
        content: [{ type: "content", content: { type: "text", text: "" } }], rawOutput: { output: "" } },
      { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "Running tests." } }
    ],
    // Poll 2: anchor finished, follow-up tool running
    [
      { sessionUpdate: "tool_call", toolCallId: "call_1", title: "npm test", kind: "execute", status: "completed",
        content: [{ type: "content", content: { type: "text", text: "pass" } }] },
      { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "Running tests." } },
      { sessionUpdate: "tool_call", toolCallId: "call_2", title: "npm run check", kind: "execute", status: "failed",
        content: [{ type: "content", content: { type: "text", text: "" } }], rawOutput: { output: "" } }
    ],
    // Poll 3+: follow-up tool completed and final message emitted
    [
      { sessionUpdate: "tool_call", toolCallId: "call_1", title: "npm test", kind: "execute", status: "completed",
        content: [{ type: "content", content: { type: "text", text: "pass" } }] },
      { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "Running tests." } },
      { sessionUpdate: "tool_call", toolCallId: "call_2", title: "npm run check", kind: "execute", status: "completed",
        content: [{ type: "content", content: { type: "text", text: "clean" } }] },
      { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "Everything passed." } }
    ]
  ];

  let step = 0;
  let now = 0;
  const appliedTools: (ToolCall | ToolCallUpdate)[] = [];
  const appliedText: { index: number; kind: string; text: string; complete: boolean }[] = [];

  const outcome = await awaitAcpBackgroundContinuation({
    unsettledToolIds: ["call_1"],
    preEndTurnToolIds: new Set(["call_1"]),
    preEndTurnTail: [{ kind: "message", text: "Running tests." }],
    loadSession: async () => {
      now += 20;
      return polls[Math.min(step++, polls.length - 1)];
    },
    applyTool: (update) => appliedTools.push(update),
    applyText: (index, kind, text, complete) => appliedText.push({ index, kind, text, complete }),
    applyPlan: () => {},
    isCancelled: () => false,
    registerCancel: () => () => {},
    closed: new Promise(() => {}),
    timing: { pollIntervalMs: 5, messageSettleMs: 30, thinkingSettleMs: 200, initialIdleSettleMs: 100, runningToolTimeoutMs: 500 },
    clock: () => now
  });

  assert.equal(outcome, "completed");
  // Poll 1 must not emit call_1 as failed while still running; Poll 2 emits call_1 completed and call_2 normalized to in_progress.
  assert.equal(appliedTools.some((tool) => tool.toolCallId === "call_1" && tool.status === "failed"), false);
  assert.equal(appliedTools.some((tool) => tool.toolCallId === "call_1" && tool.status === "completed"), true);
  assert.equal(appliedTools.some((tool) => tool.toolCallId === "call_2" && tool.status === "in_progress"), true);
  assert.equal(appliedTools.some((tool) => tool.toolCallId === "call_2" && tool.status === "completed"), true);
  assert.deepEqual(appliedText.at(-1), { index: 0, kind: "message", text: "Everything passed.", complete: true });
});

test("awaitAcpBackgroundContinuation exits immediately on cancel or agent disconnect", async () => {
  const cancelRef: { fn: (() => void) | null } = { fn: null };
  let cancelled = false;
  const neverSettled: SessionUpdate[] = [
    { sessionUpdate: "tool_call", toolCallId: "call_1", title: "sleep", kind: "execute", status: "in_progress" }
  ];

  const cancelledRun = awaitAcpBackgroundContinuation({
    unsettledToolIds: ["call_1"],
    preEndTurnToolIds: new Set(["call_1"]),
    preEndTurnTail: [],
    loadSession: async () => neverSettled,
    applyTool: () => {},
    applyText: () => {},
    applyPlan: () => {},
    isCancelled: () => cancelled,
    registerCancel: (fn) => { cancelRef.fn = fn; return () => { cancelRef.fn = null; }; },
    closed: new Promise(() => {}),
    timing: { pollIntervalMs: 5_000, runningToolTimeoutMs: 60_000 }
  });
  await new Promise((resolve) => setTimeout(resolve, 10));
  cancelled = true;
  cancelRef.fn?.();
  assert.equal(await cancelledRun, "interrupted");

  let closeAgent: () => void = () => {};
  const closed = new Promise<void>((resolve) => { closeAgent = resolve; });
  const disconnectedRun = awaitAcpBackgroundContinuation({
    unsettledToolIds: ["call_1"],
    preEndTurnToolIds: new Set(["call_1"]),
    preEndTurnTail: [],
    loadSession: async () => neverSettled,
    applyTool: () => {},
    applyText: () => {},
    applyPlan: () => {},
    isCancelled: () => false,
    registerCancel: () => () => {},
    closed,
    timing: { pollIntervalMs: 5_000, runningToolTimeoutMs: 60_000 }
  });
  await new Promise((resolve) => setTimeout(resolve, 10));
  closeAgent();
  assert.equal(await disconnectedRun, "disconnected");
});
