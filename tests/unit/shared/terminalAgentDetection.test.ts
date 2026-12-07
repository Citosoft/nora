import {
  areDetectedTerminalAgentsEqual,
  detectCodingAgentFromCommand,
  detectCodingAgentFromProcessName,
  detectCodingAgentFromTerminalTitle,
  isInteractiveShellProcessName
} from "@shared/terminalAgentDetection";
import assert from "node:assert/strict";
import test from "node:test";

test("detectCodingAgentFromCommand recognizes direct, path-qualified, env-prefixed, and chained commands", () => {
  assert.deepEqual(detectCodingAgentFromCommand("claude"), { toolId: "claude", label: "Claude Code" });
  assert.deepEqual(detectCodingAgentFromCommand("ANTHROPIC_MODEL=sonnet /opt/homebrew/bin/claude --resume"), {
    toolId: "claude",
    label: "Claude Code"
  });
  assert.deepEqual(detectCodingAgentFromCommand("cd apps/web && codex --full-auto"), {
    toolId: "codex",
    label: "Codex"
  });
  assert.deepEqual(detectCodingAgentFromCommand("npx -y @anthropic-ai/claude-code"), {
    toolId: "claude",
    label: "Claude Code"
  });
  assert.deepEqual(detectCodingAgentFromCommand("pnpm dlx @openai/codex"), {
    toolId: "codex",
    label: "Codex"
  });
  assert.deepEqual(detectCodingAgentFromCommand("gh copilot suggest"), {
    toolId: "copilot",
    label: "GitHub Copilot"
  });
  assert.deepEqual(detectCodingAgentFromCommand("cursor agent"), {
    toolId: "cursor",
    label: "Cursor"
  });
  assert.deepEqual(detectCodingAgentFromCommand("gemini"), {
    toolId: "gemini",
    label: "Gemini CLI"
  });
  assert.deepEqual(detectCodingAgentFromCommand("opencode"), {
    toolId: "opencode",
    label: "OpenCode"
  });
  assert.deepEqual(detectCodingAgentFromCommand("agy"), {
    toolId: "antigravity",
    label: "Antigravity"
  });
  assert.equal(detectCodingAgentFromCommand("npm run dev"), null);
  assert.equal(detectCodingAgentFromCommand(""), null);
});

test("detectCodingAgentFromProcessName and isInteractiveShellProcessName handle PTY process names", () => {
  assert.deepEqual(detectCodingAgentFromProcessName("claude"), { toolId: "claude", label: "Claude Code" });
  assert.deepEqual(detectCodingAgentFromProcessName("codex.exe"), { toolId: "codex", label: "Codex" });
  assert.equal(detectCodingAgentFromProcessName("node"), null);

  assert.equal(isInteractiveShellProcessName("-zsh"), true);
  assert.equal(isInteractiveShellProcessName("/bin/bash"), true);
  assert.equal(isInteractiveShellProcessName("pwsh.exe"), true);
  assert.equal(isInteractiveShellProcessName("claude"), false);
  assert.equal(isInteractiveShellProcessName("node"), false);
});

test("detectCodingAgentFromTerminalTitle extracts agent from OSC 0/2 titles", () => {
  assert.deepEqual(
    detectCodingAgentFromTerminalTitle("\u001b]0;✳ Claude Code\u0007hello"),
    { toolId: "claude", label: "Claude Code" }
  );
  assert.deepEqual(
    detectCodingAgentFromTerminalTitle("\u001b]2;OpenAI Codex\u001b\\"),
    { toolId: "codex", label: "Codex" }
  );
  assert.equal(detectCodingAgentFromTerminalTitle("\u001b]0;~/dev/nora-oss\u0007"), null);
  assert.equal(areDetectedTerminalAgentsEqual(null, undefined), true);
  assert.equal(
    areDetectedTerminalAgentsEqual({ toolId: "claude", label: "Claude Code" }, { toolId: "claude", label: "Claude Code" }),
    true
  );
  assert.equal(
    areDetectedTerminalAgentsEqual({ toolId: "claude", label: "Claude Code" }, { toolId: "codex", label: "Codex" }),
    false
  );
});
