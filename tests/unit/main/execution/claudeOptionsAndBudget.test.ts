import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import type { SDKResultError } from "@anthropic-ai/claude-agent-sdk";
import { claudeSessionExtraOptions } from "@main/providers/claude/sdkBridge";
import { ClaudeStreamNormalizer } from "@main/providers/claude/streamNormalizer";
import { decideCommand } from "@main/execution/decideCommand";
import type { DecisionContext } from "@main/types/execution/decisions.types";
import { claudeResult } from "./toolFixtures";

const BASE_WORKSPACE = {
  projectId: "proj-1",
  environmentId: "local",
  checkoutId: "main",
  path: "/repo/primary",
  branch: "main",
  versionControl: "git" as const,
  access: "write" as const
};

const BASE_PROVIDER = {
  kind: "claude" as const,
  instanceId: "claude-local",
  model: "claude-sonnet-4-6",
  reasoning: null,
  permissionPolicy: "default"
};

function makeContext(state: DecisionContext["state"] = null): DecisionContext {
  return {
    state,
    environmentId: "local",
    now: "2026-12-04T12:00:00.000Z",
    admission: {
      unfinishedEffects: () => [],
      writers: () => [],
      execution: () => null,
      header: () => null
    }
  };
}

test("claudeSessionExtraOptions forwards additionalDirectories, maxBudgetUsd, and taskBudget", () => {
  assert.deepEqual(claudeSessionExtraOptions({}), {});
  assert.deepEqual(claudeSessionExtraOptions({ additionalDirectories: [] }), {});
  assert.deepEqual(
    claudeSessionExtraOptions({
      additionalDirectories: ["/repo/a", "/repo/b"],
      maxBudgetUsd: 1.75,
      taskBudget: { total: 40_000 }
    }),
    {
      additionalDirectories: ["/repo/a", "/repo/b"],
      maxBudgetUsd: 1.75,
      taskBudget: { total: 40_000 }
    }
  );
});

test("ClaudeStreamNormalizer maps error_max_budget_usd into a clear non-retryable failure", () => {
  const normalizer = new ClaudeStreamNormalizer(Date.now());
  const baseResult: SDKResultError = {
    type: "result",
    subtype: "error_max_budget_usd",
    duration_ms: 1200,
    duration_api_ms: 900,
    is_error: true,
    num_turns: 4,
    stop_reason: null,
    total_cost_usd: 2.5,
    usage: claudeResult().usage,
    modelUsage: {},
    permission_denials: [],
    errors: [],
    uuid: randomUUID(),
    session_id: "session-1"
  };

  const framesWithCost = normalizer.accept(baseResult);
  const finishedWithCost = framesWithCost.find((frame) => frame.kind === "finished");
  assert.ok(finishedWithCost?.kind === "finished");
  assert.equal(finishedWithCost.status, "failed");
  assert.equal(finishedWithCost.failure?.code, "usage-limit");
  assert.equal(finishedWithCost.failure?.retryable, false);
  assert.match(finishedWithCost.failure?.message ?? "", /spending limit \(\$2\.50 spent\)/);

  const normalizerZero = new ClaudeStreamNormalizer(Date.now());
  const framesZero = normalizerZero.accept({ ...baseResult, total_cost_usd: 0, uuid: randomUUID() });
  const finishedZero = framesZero.find((frame) => frame.kind === "finished");
  assert.ok(finishedZero?.kind === "finished");
  assert.equal(finishedZero.failure?.message, "Claude stopped because this run reached its spending limit.");
});

test("decideCommand normalizes additionalDirectories on create and set-additional-directories, and forwards run budget", () => {
  const created = decideCommand(
    {
      kind: "create",
      commandId: "cmd-1",
      conversationId: "conv-1",
      title: "Multi-repo work",
      workspace: BASE_WORKSPACE,
      additionalDirectories: ["/repo/primary", "/repo/extra-a/", "/repo/extra-a", "/repo/extra-b"],
      provider: BASE_PROVIDER,
      parentId: null
    },
    makeContext(null)
  );
  const convEvent = created.events.find((event) => event.kind === "conversation");
  assert.ok(convEvent?.kind === "conversation");
  assert.deepEqual(convEvent.conversation.additionalDirectories, ["/repo/extra-a", "/repo/extra-b"]);

  const snapshot = {
    schemaVersion: 1 as const,
    cursor: 1,
    conversation: convEvent.conversation,
    runs: [],
    items: [],
    requests: [],
    backgroundTasks: []
  };

  // Rejects relative paths.
  assert.throws(
    () =>
      decideCommand(
        {
          kind: "set-additional-directories",
          commandId: "cmd-2",
          conversationId: "conv-1",
          additionalDirectories: ["relative/dir"]
        },
        makeContext(snapshot)
      ),
    /absolute paths/
  );

  // Updates additionalDirectories and omits field when cleared.
  const updated = decideCommand(
    {
      kind: "set-additional-directories",
      commandId: "cmd-3",
      conversationId: "conv-1",
      additionalDirectories: ["/repo/extra-c/"]
    },
    makeContext(snapshot)
  );
  const updatedConv = updated.events.find((event) => event.kind === "conversation");
  assert.ok(updatedConv?.kind === "conversation");
  assert.deepEqual(updatedConv.conversation.additionalDirectories, ["/repo/extra-c"]);

  const cleared = decideCommand(
    {
      kind: "set-additional-directories",
      commandId: "cmd-4",
      conversationId: "conv-1",
      additionalDirectories: []
    },
    makeContext({ ...snapshot, conversation: updatedConv.conversation })
  );
  const clearedConv = cleared.events.find((event) => event.kind === "conversation");
  assert.ok(clearedConv?.kind === "conversation");
  assert.equal(clearedConv.conversation.additionalDirectories, undefined);

  // Forwards budget on submit.
  const submitted = decideCommand(
    {
      kind: "submit",
      commandId: "cmd-5",
      conversationId: "conv-1",
      runId: "run-1",
      instruction: "Check status",
      budget: { maxBudgetUsd: 3.5, taskBudget: { total: 25_000 } }
    },
    makeContext(snapshot)
  );
  const runEvent = submitted.events.find((event) => event.kind === "run");
  assert.ok(runEvent?.kind === "run");
  assert.deepEqual(runEvent.run.budget, { maxBudgetUsd: 3.5, taskBudget: { total: 25_000 } });
});
