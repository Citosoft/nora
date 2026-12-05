import assert from "node:assert/strict";
import test from "node:test";
import type { SlashCommandEntry } from "@shared/types/conversation/slashCommands.types";
import {
  activeSlashCommandToken,
  countSlashCommandsByKind,
  filterSlashCommands,
  formatSlashCommandInsertion,
  groupSlashCommands,
  supportsSlashCommands
} from "@/components/app/logic/slashCommands";

test("activeSlashCommandToken matches leading slash tokens and ignores spaces or file paths", () => {
  assert.deepEqual(activeSlashCommandToken("/", 1), { start: 0, query: "" });
  assert.deepEqual(activeSlashCommandToken("/rev", 4), { start: 0, query: "rev" });
  assert.deepEqual(activeSlashCommandToken("/plugin:deploy", 14), { start: 0, query: "plugin:deploy" });
  assert.deepEqual(activeSlashCommandToken("/rev extra", 4), { start: 0, query: "rev" });

  assert.equal(activeSlashCommandToken("/rev extra", 5), null);
  assert.equal(activeSlashCommandToken("hello /rev", 10), null);
  assert.equal(activeSlashCommandToken("/Users/daniel/file.ts", 21), null);
  assert.equal(activeSlashCommandToken("/foo\nbar", 8), null);
  assert.equal(activeSlashCommandToken("", 0), null);
});

test("filterSlashCommands ranks exact, prefix, alias, substring, and description matches", () => {
  const entries: SlashCommandEntry[] = [
    { name: "usage", description: "Show usage stats", argumentHint: null, aliases: ["cost", "stats"], kind: "command", source: "claude" },
    { name: "cost-report", description: "Generate cost report", argumentHint: "<month>", kind: "skill", source: "claude" },
    { name: "audit", description: "Check cost and security", argumentHint: null, kind: "command", source: "claude" },
    { name: "Explore", description: "Explore codebase quickly", argumentHint: null, kind: "agent", source: "claude" }
  ];

  // Empty query orders by kind (command -> skill -> agent), then alphabetically.
  assert.deepEqual(
    filterSlashCommands(entries, "").map((entry) => entry.name),
    ["audit", "usage", "cost-report", "Explore"]
  );

  // "cost" matches alias exact ("usage") before prefix name ("cost-report") before description ("audit").
  assert.deepEqual(
    filterSlashCommands(entries, "cost").map((entry) => entry.name),
    ["usage", "cost-report", "audit"]
  );

  // Leading slash in query is stripped.
  assert.deepEqual(
    filterSlashCommands(entries, "/exp").map((entry) => entry.name),
    ["Explore"]
  );
});

test("formatSlashCommandInsertion formats commands, skills, and agents", () => {
  assert.equal(
    formatSlashCommandInsertion({ name: "compact", description: "", kind: "command", source: "claude" }),
    "/compact"
  );
  assert.equal(
    formatSlashCommandInsertion({ name: "plugin:deploy", description: "", kind: "skill", source: "claude" }),
    "/plugin:deploy"
  );
  assert.equal(
    formatSlashCommandInsertion({ name: "Explore", description: "", kind: "agent", source: "claude" }),
    "Use the Explore agent to"
  );
});

test("supportsSlashCommands enables Claude and ACP providers only", () => {
  assert.equal(supportsSlashCommands("claude"), true);
  assert.equal(supportsSlashCommands("cursor"), true);
  assert.equal(supportsSlashCommands("opencode"), true);
  assert.equal(supportsSlashCommands("codex"), false);
  assert.equal(supportsSlashCommands("nora"), false);
});

test("filterSlashCommands supports category filtering, multi-word queries, counts, and grouping", () => {
  const entries: SlashCommandEntry[] = [
    { name: "compact", description: "Compact conversation history", kind: "command", source: "claude" },
    { name: "git-commit", description: "Create a git commit message", kind: "skill", source: "claude" },
    { name: "Explore", description: "Explore codebase quickly", kind: "agent", source: "claude" },
    { name: "Plan", description: "Plan architecture changes", kind: "agent", source: "claude" }
  ];

  assert.deepEqual(
    filterSlashCommands(entries, "git message").map((entry) => entry.name),
    ["git-commit"]
  );
  assert.deepEqual(
    filterSlashCommands(entries, "", "agent").map((entry) => entry.name),
    ["Explore", "Plan"]
  );
  assert.deepEqual(countSlashCommandsByKind(entries, ""), { all: 4, command: 1, skill: 1, agent: 2 });

  const { groups, flat } = groupSlashCommands(filterSlashCommands(entries, ""));
  assert.deepEqual(
    groups.map((group) => ({ kind: group.kind, label: group.label, startIndex: group.startIndex, count: group.entries.length })),
    [
      { kind: "command", label: "Commands", startIndex: 0, count: 1 },
      { kind: "skill", label: "Skills", startIndex: 1, count: 1 },
      { kind: "agent", label: "Agents", startIndex: 2, count: 2 }
    ]
  );
  assert.deepEqual(flat.map((entry) => entry.name), ["compact", "git-commit", "Explore", "Plan"]);
});
