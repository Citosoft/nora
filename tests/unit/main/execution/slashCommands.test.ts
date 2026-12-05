import assert from "node:assert/strict";
import test from "node:test";
import type { AgentInfo, SlashCommand } from "@anthropic-ai/claude-agent-sdk";
import { createClaudeSlashCommands, normalizeClaudeSlashCommands } from "@main/providers/claude/commands";
import { normalizeAcpSlashCommands } from "@main/providers/acp/commands";

test("normalizeClaudeSlashCommands normalizes commands, skills, and agents with builtin precedence", () => {
  const commands: SlashCommand[] = [
    { name: "/review", description: "  Custom review skill  ", argumentHint: "<pr>", builtin: false },
    { name: "review", description: "Built-in review command", argumentHint: " <target> ", builtin: true, aliases: ["/rev", "review", "rev", ""] },
    { name: "plugin:deploy", description: "Deploy plugin skill", argumentHint: "   " },
    { name: "   ", description: "Empty name should be skipped", argumentHint: "" }
  ];
  const agents: AgentInfo[] = [
    { name: "Explore", description: "  Fast codebase explorer  ", model: "haiku" },
    { name: "explore", description: "Duplicate case-insensitive agent should be skipped" },
    { name: "review", description: "Agent sharing a name with a command stays distinct by kind" }
  ];

  const result = normalizeClaudeSlashCommands(commands, agents);
  assert.deepEqual(result, [
    {
      name: "review",
      description: "Built-in review command",
      argumentHint: "<target>",
      aliases: ["rev"],
      kind: "command",
      source: "claude"
    },
    {
      name: "plugin:deploy",
      description: "Deploy plugin skill",
      argumentHint: null,
      kind: "skill",
      source: "claude"
    },
    {
      name: "Explore",
      description: "Fast codebase explorer",
      argumentHint: null,
      kind: "agent",
      source: "claude"
    },
    {
      name: "review",
      description: "Agent sharing a name with a command stays distinct by kind",
      argumentHint: null,
      kind: "agent",
      source: "claude"
    }
  ]);
});

test("createClaudeSlashCommands caches per workspace, respects TTL, and evicts failed reads", async () => {
  let clock = 1_000;
  let calls = 0;
  let shouldFail = false;

  const reader = createClaudeSlashCommands(
    { executablePath: "/usr/bin/claude" },
    {
      ttlMs: 10_000,
      now: () => clock,
      read: async (cwd) => {
        calls++;
        if (shouldFail) throw new Error("boom");
        return {
          commands: [{ name: "help", description: `Help in ${cwd}`, argumentHint: "", builtin: true }],
          agents: [{ name: "Plan", description: "Plan changes" }]
        };
      }
    }
  );

  // Concurrent reads for the same workspace share one invocation.
  const [first, second] = await Promise.all([reader("/repo/a"), reader("/repo/a")]);
  assert.equal(calls, 1);
  assert.equal(first.length, 2);
  assert.deepEqual(first, second);

  // Different workspace triggers a separate read.
  await reader("/repo/b");
  assert.equal(calls, 2);

  // After TTL expires, next read refreshes.
  clock += 10_000;
  await reader("/repo/a");
  assert.equal(calls, 3);

  // A failed read is evicted from cache so a subsequent retry succeeds.
  clock += 10_000;
  shouldFail = true;
  await assert.rejects(() => reader("/repo/a"), /boom/);
  assert.equal(calls, 4);

  shouldFail = false;
  const recovered = await reader("/repo/a");
  assert.equal(calls, 5);
  assert.equal(recovered[0]?.name, "help");
});

test("normalizeAcpSlashCommands trims names, deduplicates, and preserves inputHint", () => {
  const result = normalizeAcpSlashCommands([
    { name: "/compact", description: "  Compact context  ", inputHint: " <focus> " },
    { name: "compact", description: "Duplicate ignored", inputHint: null },
    { name: "reset", description: "Reset session", inputHint: "   " },
    { name: " / ", description: "Empty ignored", inputHint: null }
  ]);

  assert.deepEqual(result, [
    { name: "compact", description: "Compact context", argumentHint: "<focus>", kind: "command", source: "acp" },
    { name: "reset", description: "Reset session", argumentHint: null, kind: "command", source: "acp" }
  ]);
});
