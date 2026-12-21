import fs from "node:fs";
import { buildProcessEnv } from "../processEnv";

export function isWindows(): boolean {
  return process.platform === "win32";
}

export function getShell(): string {
  if (isWindows()) {
    return process.env.ComSpec || "cmd.exe";
  }

  const configuredShell = resolvePosixShellExecutable(process.env.SHELL || "");
  if (configuredShell) {
    return configuredShell;
  }

  for (const fallback of ["/bin/zsh", "/bin/bash", "/bin/sh"]) {
    if (fs.existsSync(fallback)) {
      return fallback;
    }
  }

  return "sh";
}

export function getShellArgs(command: string): string[] {
  if (isWindows()) {
    return ["/d", "/s", "/c", command];
  }
  return ["-lc", command];
}

export function splitCommandArguments(command: string): string[] {
  const matches = command.match(/"[^"]*"|\S+/g) || [];
  return matches.map((part) =>
    part.startsWith("\"") && part.endsWith("\"")
      ? part.slice(1, -1)
      : part
  );
}

function resolvePosixShellExecutable(shellValue: string): string | null {
  const trimmed = shellValue.trim();
  if (!trimmed) {
    return null;
  }

  const parsed = splitCommandArguments(trimmed);
  const candidate = (parsed?.[0] || trimmed.split(/\s+/)[0] || "").trim();
  if (!candidate) {
    return null;
  }

  if (candidate.startsWith("/")) {
    return fs.existsSync(candidate) ? candidate : null;
  }

  for (const location of ["/bin", "/usr/bin", "/usr/local/bin", "/opt/homebrew/bin"]) {
    const resolved = `${location}/${candidate}`;
    if (fs.existsSync(resolved)) {
      return resolved;
    }
  }

  return null;
}

export function getInstallCommandExecution(command: string): { executable: string; args: string[] } {
  if (isWindows()) {
    const powershellMatch = command.match(/^(powershell(?:\.exe)?|pwsh(?:\.exe)?)\s+(.+)$/i);
    if (powershellMatch) {
      return {
        executable: powershellMatch[1],
        args: splitCommandArguments(powershellMatch[2])
      };
    }
  }

  return {
    executable: getShell(),
    args: getShellArgs(command)
  };
}

export function getShellArgsForExecutable(executable: string, command: string): string[] {
  const normalized = executable.toLowerCase();
  if (normalized.endsWith("cmd.exe")) {
    return ["/d", "/s", "/c", command];
  }
  if (normalized.endsWith("powershell.exe") || normalized.endsWith("pwsh.exe")) {
    return ["-NoLogo", "-NoExit", "-Command", command];
  }
  if (normalized.endsWith("bash.exe") || normalized.endsWith("/bash") || normalized.endsWith("/zsh") || normalized.endsWith("/sh")) {
    return ["-lc", command];
  }
  return getShellArgs(command);
}

export function getPtyShellArgs(command: string): string[] {
  return getShellArgs(command);
}

export function getPtyEnv(
  baseEnv: NodeJS.ProcessEnv,
  extraEnv: Record<string, string>,
  cols: number,
  rows: number
): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {
    ...buildProcessEnv(baseEnv, extraEnv),
    TERM: "xterm-256color",
    COLORTERM: "truecolor",
    TERM_PROGRAM: "nora",
    COLUMNS: String(cols),
    LINES: String(rows),
    LANG: baseEnv.LANG || "en_GB.UTF-8",
    LC_ALL: baseEnv.LC_ALL || ""
  };

  delete env.PS1;
  delete env.PS2;
  delete env.PS3;
  delete env.PS4;
  delete env.PROMPT;
  delete env.PROMPT_COMMAND;
  delete env.RPROMPT;
  delete env.RPS1;

  return env;
}

export function hasShellMetacharacters(command: string): boolean {
  return /[|&;<>()$`]/.test(command);
}

export function parseCommandArgs(command: string): string[] | null {
  const args: string[] = [];
  let current = "";
  let quote: "'" | "\"" | null = null;
  let escaping = false;

  for (const char of command) {
    if (escaping) {
      current += char;
      escaping = false;
      continue;
    }

    if (char === "\\") {
      escaping = true;
      continue;
    }

    if (quote) {
      if (char === quote) {
        quote = null;
      } else {
        current += char;
      }
      continue;
    }

    if (char === "'" || char === "\"") {
      quote = char;
      continue;
    }

    if (/\s/.test(char)) {
      if (current) {
        args.push(current);
        current = "";
      }
      continue;
    }

    current += char;
  }

  if (escaping || quote) {
    return null;
  }

  if (current) {
    args.push(current);
  }

  return args.length ? args : null;
}

export function stripAnsi(value: string): string {
  return value
    .replace(/\u001b\][^\u0007]*(?:\u0007|\u001b\\)/g, "")
    .replace(/\u001b\[[0-9;?]*[ -/]*[@-~]/g, "");
}
