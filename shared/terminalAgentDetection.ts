import type { DetectedTerminalAgent } from "@shared/types/session.types";

const AGENT_BY_EXECUTABLE: Record<string, DetectedTerminalAgent> = {
  claude: { toolId: "claude", label: "Claude Code" },
  "claude-code": { toolId: "claude", label: "Claude Code" },
  codex: { toolId: "codex", label: "Codex" },
  gemini: { toolId: "gemini", label: "Gemini CLI" },
  opencode: { toolId: "opencode", label: "OpenCode" },
  "cursor-agent": { toolId: "cursor", label: "Cursor" },
  copilot: { toolId: "copilot", label: "GitHub Copilot" },
  amp: { toolId: "amp", label: "Amp" },
  goose: { toolId: "goose", label: "Goose" },
  qwen: { toolId: "qwen", label: "Qwen Code" },
  "qwen-code": { toolId: "qwen", label: "Qwen Code" },
  cline: { toolId: "cline", label: "Cline" },
  kilo: { toolId: "kilo", label: "Kilo" },
  kilocode: { toolId: "kilo", label: "Kilo" },
  kiro: { toolId: "kiro", label: "Kiro" },
  "kiro-cli": { toolId: "kiro", label: "Kiro" },
  pi: { toolId: "pi", label: "Pi" },
  droid: { toolId: "droid", label: "Droid" },
  kimi: { toolId: "kimi", label: "Kimi" },
  vibe: { toolId: "mistral-vibe", label: "Mistral Vibe" },
  "mistral-vibe": { toolId: "mistral-vibe", label: "Mistral Vibe" },
  auggie: { toolId: "aug", label: "Augment" },
  agy: { toolId: "antigravity", label: "Antigravity" },
  antigravity: { toolId: "antigravity", label: "Antigravity" }
};

const AGENT_BY_PACKAGE: Array<{ pattern: RegExp; agent: DetectedTerminalAgent }> = [
  { pattern: /^@anthropic-ai\/claude-code(?:@.+)?$/i, agent: AGENT_BY_EXECUTABLE.claude },
  { pattern: /^@openai\/codex(?:@.+)?$/i, agent: AGENT_BY_EXECUTABLE.codex },
  { pattern: /^@google\/gemini-cli(?:@.+)?$/i, agent: AGENT_BY_EXECUTABLE.gemini },
  { pattern: /^opencode(?:-ai)?(?:@.+)?$/i, agent: AGENT_BY_EXECUTABLE.opencode },
  { pattern: /^@sourcegraph\/amp(?:@.+)?$/i, agent: AGENT_BY_EXECUTABLE.amp },
  { pattern: /^@qwen-code\/qwen-code(?:@.+)?$/i, agent: AGENT_BY_EXECUTABLE.qwen },
  { pattern: /^@github\/copilot(?:@.+)?$/i, agent: AGENT_BY_EXECUTABLE.copilot },
  { pattern: /^@kilocode\/cli(?:@.+)?$/i, agent: AGENT_BY_EXECUTABLE.kilo }
];

const AGENT_BY_TITLE: Array<{ pattern: RegExp; agent: DetectedTerminalAgent }> = [
  { pattern: /\bclaude(?:\s+code)?\b/i, agent: AGENT_BY_EXECUTABLE.claude },
  { pattern: /\b(?:openai\s+)?codex\b/i, agent: AGENT_BY_EXECUTABLE.codex },
  { pattern: /\bgemini(?:\s+cli)?\b/i, agent: AGENT_BY_EXECUTABLE.gemini },
  { pattern: /\bopencode\b/i, agent: AGENT_BY_EXECUTABLE.opencode },
  { pattern: /\bcursor\s+agent\b/i, agent: AGENT_BY_EXECUTABLE["cursor-agent"] },
  { pattern: /\bgithub\s+copilot\b/i, agent: AGENT_BY_EXECUTABLE.copilot },
  { pattern: /\bantigravity\b/i, agent: AGENT_BY_EXECUTABLE.antigravity },
  { pattern: /\bkiro\b/i, agent: AGENT_BY_EXECUTABLE.kiro },
  { pattern: /\bcline\b/i, agent: AGENT_BY_EXECUTABLE.cline }
];

const INTERACTIVE_SHELL_NAMES = new Set([
  "sh",
  "bash",
  "zsh",
  "fish",
  "dash",
  "ksh",
  "csh",
  "tcsh",
  "nu",
  "elvish",
  "xonsh",
  "pwsh",
  "powershell",
  "cmd",
  "login"
]);

const COMMAND_RUNNERS = new Set(["npx", "pnpx", "bunx", "uvx", "exec", "env", "nohup", "caffeinate", "time"]);

function normalizeExecutableName(token: string): string {
  const unquoted = token.replace(/^['"]|['"]$/g, "").trim();
  const base = unquoted.split(/[\\/]/).pop() ?? unquoted;
  return base.replace(/^-+/, "").replace(/\.(?:exe|cmd|bat|ps1|sh)$/i, "").toLowerCase();
}

function tokenizeSimpleCommand(segment: string): string[] {
  const matches = segment.match(/"[^"]*"|'[^']*'|\S+/g);
  return matches ? matches.map((token) => token.trim()).filter(Boolean) : [];
}

function detectFromSegment(segment: string): DetectedTerminalAgent | null {
  const tokens = tokenizeSimpleCommand(segment);
  let index = 0;

  while (index < tokens.length) {
    const token = tokens[index] ?? "";
    if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(token)) {
      index += 1;
      continue;
    }

    const normalized = normalizeExecutableName(token);
    if (!normalized) {
      index += 1;
      continue;
    }

    const directMatch = AGENT_BY_EXECUTABLE[normalized];
    if (directMatch) {
      return directMatch;
    }

    const nextToken = tokens[index + 1] ? normalizeExecutableName(tokens[index + 1]!) : "";
    if (normalized === "gh" && nextToken === "copilot") {
      return AGENT_BY_EXECUTABLE.copilot;
    }
    if (normalized === "cursor" && nextToken === "agent") {
      return AGENT_BY_EXECUTABLE["cursor-agent"];
    }

    if (COMMAND_RUNNERS.has(normalized)) {
      index += 1;
      while (index < tokens.length && (tokens[index] ?? "").startsWith("-")) {
        index += 1;
      }
      const packageToken = (tokens[index] ?? "").replace(/^['"]|['"]$/g, "");
      const packageMatch = AGENT_BY_PACKAGE.find((entry) => entry.pattern.test(packageToken));
      if (packageMatch) {
        return packageMatch.agent;
      }
      continue;
    }

    if ((normalized === "pnpm" || normalized === "yarn" || normalized === "npm" || normalized === "bun") &&
      (nextToken === "dlx" || nextToken === "exec" || nextToken === "x")) {
      index += 2;
      while (index < tokens.length && (tokens[index] ?? "").startsWith("-")) {
        index += 1;
      }
      const packageToken = (tokens[index] ?? "").replace(/^['"]|['"]$/g, "");
      const packageMatch = AGENT_BY_PACKAGE.find((entry) => entry.pattern.test(packageToken));
      if (packageMatch) {
        return packageMatch.agent;
      }
      continue;
    }

    return null;
  }

  return null;
}

export function detectCodingAgentFromCommand(command: string | null | undefined): DetectedTerminalAgent | null {
  const trimmed = command?.trim() ?? "";
  if (!trimmed) {
    return null;
  }

  const segments = trimmed.split(/(?:&&|\|\||;)/).map((part) => part.trim()).filter(Boolean);
  for (let i = segments.length - 1; i >= 0; i -= 1) {
    const detected = detectFromSegment(segments[i]!);
    if (detected) {
      return detected;
    }
  }

  return null;
}

export function detectCodingAgentFromProcessName(processName: string | null | undefined): DetectedTerminalAgent | null {
  const normalized = normalizeExecutableName(processName ?? "");
  if (!normalized) {
    return null;
  }
  return AGENT_BY_EXECUTABLE[normalized] ?? null;
}

export function isInteractiveShellProcessName(processName: string | null | undefined): boolean {
  const normalized = normalizeExecutableName(processName ?? "");
  return Boolean(normalized && INTERACTIVE_SHELL_NAMES.has(normalized));
}

export function detectCodingAgentFromTerminalTitle(chunk: string): DetectedTerminalAgent | null {
  if (!chunk.includes("\u001b]")) {
    return null;
  }

  const oscTitlePattern = /\u001b\](?:0|2);([^\u0007\u001b]*)(?:\u0007|\u001b\\)/g;
  let lastTitle = "";
  let match = oscTitlePattern.exec(chunk);
  while (match) {
    lastTitle = (match[1] ?? "").trim();
    match = oscTitlePattern.exec(chunk);
  }

  if (!lastTitle) {
    return null;
  }

  const titleMatch = AGENT_BY_TITLE.find((entry) => entry.pattern.test(lastTitle));
  return titleMatch?.agent ?? null;
}

export function areDetectedTerminalAgentsEqual(
  left: DetectedTerminalAgent | null | undefined,
  right: DetectedTerminalAgent | null | undefined
): boolean {
  return (left?.toolId ?? null) === (right?.toolId ?? null) && (left?.label ?? null) === (right?.label ?? null);
}
