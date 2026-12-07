import assert from "node:assert/strict";
import test from "node:test";
import {
  isTuiOnlySlashCommand,
  mergeNoraSlashCommands,
  parseNoraSlashCommand
} from "@shared/conversations/noraSlashCommands";
import type { SlashCommandEntry } from "@shared/types/conversation/slashCommands.types";

test("parseNoraSlashCommand recognizes built-in Nora commands and leaves normal prompts alone", () => {
  assert.deepEqual(parseNoraSlashCommand("/btw check this"), { kind: "side-chat", prompt: "check this" });
  assert.deepEqual(parseNoraSlashCommand("/compact"), { kind: "compact" });
  assert.deepEqual(parseNoraSlashCommand("  /NEW "), { kind: "new-thread" });
  assert.deepEqual(parseNoraSlashCommand("/clear"), { kind: "new-thread" });
  assert.deepEqual(parseNoraSlashCommand("/model"), { kind: "model-picker" });
  assert.deepEqual(parseNoraSlashCommand("/review src/app.ts"), { kind: "none" });
  assert.deepEqual(parseNoraSlashCommand("hello world"), { kind: "none" });
});

test("mergeNoraSlashCommands filters TUI-only commands and deduplicates Nora built-ins", () => {
  assert.equal(isTuiOnlySlashCommand("vim"), true);
  assert.equal(isTuiOnlySlashCommand("/theme"), true);
  assert.equal(isTuiOnlySlashCommand("review"), false);

  const providerEntries: SlashCommandEntry[] = [
    { name: "vim", description: "Toggle vim mode", kind: "command", source: "claude" },
    { name: "mcp", description: "Open MCP TUI dialog", kind: "command", source: "claude" },
    { name: "hooks", description: "Open hooks TUI dialog", kind: "command", source: "claude" },
    { name: "init", description: "Initialize CLAUDE.md", kind: "command", source: "claude" },
    { name: "compact", description: "Provider compact", kind: "command", source: "claude" },
    { name: "review", description: "Review code", kind: "skill", source: "claude" },
    { name: "researcher", description: "Research subagent", kind: "agent", source: "claude" }
  ];

  const withCompact = mergeNoraSlashCommands(providerEntries, { canCompact: true });
  assert.deepEqual(withCompact.map((entry) => entry.name), ["btw", "compact", "new", "model", "init", "review", "researcher"]);
  assert.equal(withCompact.find((entry) => entry.name === "compact")?.source, "nora");

  const withoutCompact = mergeNoraSlashCommands(providerEntries, { canCompact: false });
  assert.deepEqual(withoutCompact.map((entry) => entry.name), ["btw", "new", "model", "init", "review", "researcher"]);
});
