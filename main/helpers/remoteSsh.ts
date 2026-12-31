import type {
  ListRemoteDirectoriesPayload,
  ListRemoteDirectoriesResult,
  RemoteDirectoryEntry,
  SshConnectionTargetPayload,
  TestSshConnectionResult
} from "@shared/appTypes";
import { execFile } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";
import { buildProcessEnv } from "../processEnv";
import type {
  EffectiveSshConfig,
  ParsedRemoteDirectoryListing,
  ParsedRemotePathInspection,
  RemotePathInspectionState,
  RemoteSshServiceDeps,
  ResolvedSshTarget,
  VerifiedRemoteDirectory
} from "../types/remoteSsh.types";

const defaultExecFileAsync = promisify(execFile);
const DEFAULT_SSH_INSPECT_TIMEOUT_MS = 15_000;
const SSH_CONFIG_LOOKUP_TIMEOUT_MS = 5_000;

export function shellQuote(value: string): string {
  return `'${value.replace(/'/g, `'\"'\"'`)}'`;
}

export function normalizeRemoteShellPath(value: string): string {
  const normalized = value.replace(/\\/g, "/");
  if (normalized === "~" || normalized === "~/") {
    return "$HOME";
  }
  if (normalized.startsWith("~/")) {
    return `$HOME/${normalized.slice(2)}`;
  }
  return normalized;
}

/**
 * Safely renders a POSIX remote path for shell commands while allowing `$HOME` expansion
 * for `~`, `~/...`, `$HOME`, and `$HOME/...` without breaking paths containing spaces or quotes.
 */
export function renderRemoteShellPath(value: string): string {
  const normalized = normalizeRemoteShellPath(value);
  if (!normalized || normalized === "$HOME" || normalized === "$HOME/") {
    return '"$HOME"';
  }
  if (normalized.startsWith("$HOME/")) {
    const suffix = normalized.slice("$HOME/".length);
    return suffix ? `"$HOME"/${shellQuote(suffix)}` : '"$HOME"';
  }
  return shellQuote(normalized);
}

export function formatSshDestination(target: {
  host: string;
  user?: string | null;
  alias?: string | null;
}): string {
  const destinationHost = target.alias?.trim() || target.host.trim();
  const user = target.user?.trim();
  return user ? `${user}@${destinationHost}` : destinationHost;
}

export function buildSshBaseArgs(options: {
  port?: number | null;
  connectTimeoutSeconds?: number;
  controlPath?: string | null;
}): string[] {
  const args = [
    "-o",
    "BatchMode=yes",
    "-o",
    "StrictHostKeyChecking=accept-new",
    "-o",
    `ConnectTimeout=${options.connectTimeoutSeconds ?? 10}`
  ];
  if (options.controlPath) {
    args.push(
      "-o",
      "ControlMaster=auto",
      "-o",
      "ControlPersist=60",
      "-o",
      `ControlPath=${options.controlPath}`
    );
  }
  if (options.port && Number.isInteger(options.port) && options.port > 0) {
    args.push("-p", String(options.port));
  }
  return args;
}

export function parseEffectiveSshConfigOutput(stdout: string): EffectiveSshConfig {
  let hostname: string | null = null;
  let user: string | null = null;
  let port: number | null = null;

  for (const rawLine of stdout.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      continue;
    }
    const separatorIndex = trimmed.search(/\s+/);
    if (separatorIndex <= 0) {
      continue;
    }
    const key = trimmed.slice(0, separatorIndex).toLowerCase();
    const value = trimmed.slice(separatorIndex).trim();
    if (!value) {
      continue;
    }
    if (key === "hostname" && hostname === null) {
      hostname = value;
    } else if (key === "user" && user === null) {
      user = value;
    } else if (key === "port" && port === null) {
      const parsedPort = Number.parseInt(value, 10);
      port = Number.isInteger(parsedPort) && parsedPort > 0 ? parsedPort : null;
    }
  }

  return { hostname, user, port };
}

export function extractSshErrorMessage(error: unknown, fallback: string): string {
  const stderr =
    error && typeof error === "object" && "stderr" in error && typeof error.stderr === "string"
      ? error.stderr.trim()
      : "";
  const stdout =
    error && typeof error === "object" && "stdout" in error && typeof error.stdout === "string"
      ? error.stdout.trim()
      : "";
  const rawMessage = error instanceof Error ? error.message.trim() : "";

  const candidate = stderr || stdout || rawMessage;
  if (!candidate) {
    return fallback;
  }

  const lines = candidate
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith("Command failed:"));
  if (lines.length > 0) {
    return lines.join(" ");
  }

  return candidate;
}

const INSPECT_REMOTE_PATH_SCRIPT =
  'raw=$1; case "$raw" in ""|"~") target=$HOME ;; "~/"*) target=$HOME/${raw#"~/"} ;; *) target=$raw ;; esac; ' +
  'printf "__NORA_HOME__\t%s\n" "$HOME"; ' +
  'if [ ! -e "$target" ]; then printf "__NORA_STATE__\tmissing\n"; exit 0; fi; ' +
  'if [ ! -d "$target" ]; then printf "__NORA_STATE__\tnot_directory\n"; exit 0; fi; ' +
  'if ! cd "$target" 2>/dev/null; then printf "__NORA_STATE__\tno_access\n"; exit 0; fi; ' +
  'resolved=$(pwd); is_git=0; ' +
  'if git rev-parse --is-inside-work-tree >/dev/null 2>&1; then is_git=1; elif [ -e "$resolved/.git" ]; then is_git=1; fi; ' +
  'printf "__NORA_STATE__\tok\n"; ' +
  'printf "__NORA_PATH__\t%s\n" "$resolved"; ' +
  'printf "__NORA_GIT__\t%s\n" "$is_git"';

const LIST_REMOTE_DIRECTORIES_SCRIPT =
  'raw=$1; case "$raw" in ""|"~") target=$HOME ;; "~/"*) target=$HOME/${raw#"~/"} ;; *) target=$raw ;; esac; ' +
  'printf "__NORA_HOME__\t%s\n" "$HOME"; ' +
  'if [ ! -e "$target" ]; then printf "__NORA_ERR__\tmissing\n"; exit 0; fi; ' +
  'if [ ! -d "$target" ]; then printf "__NORA_ERR__\tnot_directory\n"; exit 0; fi; ' +
  'if ! cd "$target" 2>/dev/null; then printf "__NORA_ERR__\tno_access\n"; exit 0; fi; ' +
  'current=$(pwd); is_git=0; ' +
  'if [ -e "$current/.git" ]; then is_git=1; fi; ' +
  'printf "__NORA_CWD__\t%s\n" "$current"; ' +
  'printf "__NORA_GIT__\t%s\n" "$is_git"; ' +
  'for entry in ./* ./.[!.]* ./..?*; do ' +
  '[ -d "$entry" ] || continue; ' +
  'name=${entry#./}; child_git=0; ' +
  'if [ -e "$entry/.git" ]; then child_git=1; fi; ' +
  'printf "__NORA_DIR__\t%s\t%s\n" "$child_git" "$name"; ' +
  "done";

export function buildInspectRemotePathCommand(rawPath: string): string {
  return `sh -c ${shellQuote(INSPECT_REMOTE_PATH_SCRIPT)} -- ${shellQuote(rawPath.trim().replace(/\\/g, "/"))}`;
}

export function buildListRemoteDirectoriesCommand(rawPath: string): string {
  return `sh -c ${shellQuote(LIST_REMOTE_DIRECTORIES_SCRIPT)} -- ${shellQuote(rawPath.trim().replace(/\\/g, "/"))}`;
}

function isRemotePathInspectionState(value: string): value is RemotePathInspectionState {
  return value === "ok" || value === "missing" || value === "not_directory" || value === "no_access";
}

export function parseInspectRemotePathOutput(stdout: string): ParsedRemotePathInspection {
  let homeDirectory: string | null = null;
  let state: RemotePathInspectionState = "missing";
  let resolvedPath: string | null = null;
  let isGitRepository = false;

  for (const rawLine of stdout.split(/\r?\n/)) {
    if (!rawLine) {
      continue;
    }
    const [marker, ...rest] = rawLine.split("\t");
    const value = rest.join("\t");
    if (marker === "__NORA_HOME__") {
      homeDirectory = value.trim() || null;
    } else if (marker === "__NORA_STATE__" && isRemotePathInspectionState(value.trim())) {
      state = value.trim() as RemotePathInspectionState;
    } else if (marker === "__NORA_PATH__") {
      resolvedPath = value.trim() || null;
    } else if (marker === "__NORA_GIT__") {
      isGitRepository = value.trim() === "1";
    }
  }

  return {
    homeDirectory,
    state,
    resolvedPath,
    isGitRepository
  };
}

export function parseListRemoteDirectoriesOutput(stdout: string): ParsedRemoteDirectoryListing {
  let homeDirectory: string | null = null;
  let errorCode: ParsedRemoteDirectoryListing["errorCode"] = null;
  let currentPath: string | null = null;
  let isGitRepository = false;
  const entries: ParsedRemoteDirectoryListing["entries"] = [];

  for (const rawLine of stdout.split(/\r?\n/)) {
    if (!rawLine) {
      continue;
    }
    const parts = rawLine.split("\t");
    const marker = parts[0];
    if (marker === "__NORA_HOME__") {
      homeDirectory = parts.slice(1).join("\t").trim() || null;
    } else if (marker === "__NORA_ERR__") {
      const candidate = parts.slice(1).join("\t").trim();
      if (candidate === "missing" || candidate === "not_directory" || candidate === "no_access") {
        errorCode = candidate;
      }
    } else if (marker === "__NORA_CWD__") {
      currentPath = parts.slice(1).join("\t").trim() || null;
    } else if (marker === "__NORA_GIT__") {
      isGitRepository = parts.slice(1).join("\t").trim() === "1";
    } else if (marker === "__NORA_DIR__" && parts.length >= 3) {
      const name = parts.slice(2).join("\t");
      if (name && name !== "." && name !== "..") {
        entries.push({
          name,
          isGitRepository: parts[1]?.trim() === "1"
        });
      }
    }
  }

  return {
    homeDirectory,
    errorCode,
    currentPath,
    isGitRepository,
    entries
  };
}

function describeRemotePathError(
  state: Exclude<RemotePathInspectionState, "ok">,
  requestedPath: string,
  hostLabel: string
): string {
  const displayPath = requestedPath.trim() || "~";
  if (state === "missing") {
    return `Remote folder "${displayPath}" does not exist on ${hostLabel}.`;
  }
  if (state === "not_directory") {
    return `Remote path "${displayPath}" is not a folder on ${hostLabel}.`;
  }
  return `Cannot access remote folder "${displayPath}" on ${hostLabel}.`;
}

function buildDirectoryEntries(
  currentPath: string,
  parsedEntries: ParsedRemoteDirectoryListing["entries"]
): RemoteDirectoryEntry[] {
  const seen = new Set<string>();
  const normalizedBase = currentPath === "/" ? "" : currentPath.replace(/\/+$/, "");
  const entries: RemoteDirectoryEntry[] = [];

  for (const entry of parsedEntries) {
    if (seen.has(entry.name)) {
      continue;
    }
    seen.add(entry.name);
    entries.push({
      name: entry.name,
      path: `${normalizedBase}/${entry.name}`,
      isGitRepository: entry.isGitRepository,
      isHidden: entry.name.startsWith(".")
    });
  }

  return entries.sort((left, right) => left.name.localeCompare(right.name, undefined, { sensitivity: "base" }));
}

export function createRemoteSshHelpers(deps: RemoteSshServiceDeps) {
  const nowMs = deps.nowMs ?? (() => Date.now());
  const commandTimeoutMs = deps.commandTimeoutMs ?? DEFAULT_SSH_INSPECT_TIMEOUT_MS;

  async function lookupEffectiveSshConfig(
    sshExecutable: string,
    destination: string,
    port?: number | null
  ): Promise<EffectiveSshConfig | null> {
    const args = ["-G"];
    if (port && Number.isInteger(port) && port > 0) {
      args.push("-p", String(port));
    }
    args.push(destination);
    try {
      const { stdout } = await deps.execFileAsync(sshExecutable, args, {
        windowsHide: true,
        maxBuffer: 1024 * 1024,
        timeout: SSH_CONFIG_LOOKUP_TIMEOUT_MS,
        env: deps.buildProcessEnv(process.env)
      });
      return parseEffectiveSshConfigOutput(stdout);
    } catch {
      return null;
    }
  }

  async function resolveSshTarget(
    sshExecutable: string,
    payload: SshConnectionTargetPayload
  ): Promise<ResolvedSshTarget> {
    const rawHost = payload.host.trim();
    const rawAlias = payload.alias?.trim() || "";
    const lookupHost = rawAlias || rawHost;
    if (!lookupHost) {
      throw new Error("Enter an SSH host or select a saved host first.");
    }

    const resolvedPayload = await deps.resolveRemotePayload({
      ...payload,
      host: lookupHost,
      remotePath: (payload.remotePath || "").trim(),
      alias: rawAlias || undefined,
      connectionMode: "ssh"
    });

    const destinationForLookup = formatSshDestination({
      host: resolvedPayload.host,
      user: resolvedPayload.user,
      alias: resolvedPayload.alias || rawAlias || null
    });
    const effectiveConfig = await lookupEffectiveSshConfig(
      sshExecutable,
      destinationForLookup,
      resolvedPayload.port ?? payload.port ?? null
    );

    const host = (resolvedPayload.host || effectiveConfig?.hostname || rawHost || rawAlias).trim();
    const user = (resolvedPayload.user || effectiveConfig?.user || "").trim();
    const port = resolvedPayload.port ?? payload.port ?? effectiveConfig?.port ?? null;
    const alias = (resolvedPayload.alias || rawAlias || null)?.trim() || null;

    if (!host) {
      throw new Error("Enter an SSH host or select a saved host first.");
    }
    if (!user) {
      throw new Error("A remote SSH user is required for SSH connections.");
    }

    return {
      host,
      user,
      port,
      alias,
      remotePath: (payload.remotePath || "").trim()
    };
  }

  async function runSshCommand(
    sshExecutable: string,
    target: ResolvedSshTarget,
    command: string
  ): Promise<{ stdout: string; stderr: string }> {
    const args = [
      ...buildSshBaseArgs({ port: target.port, connectTimeoutSeconds: 10 }),
      formatSshDestination(target),
      command
    ];
    return deps.execFileAsync(sshExecutable, args, {
      windowsHide: true,
      maxBuffer: 8 * 1024 * 1024,
      timeout: commandTimeoutMs,
      env: deps.buildProcessEnv(process.env)
    });
  }

  async function resolveAndVerifyRemoteDirectory(
    payload: SshConnectionTargetPayload
  ): Promise<VerifiedRemoteDirectory> {
    const sshExecutable = await deps.findSshExecutable();
    if (!sshExecutable) {
      throw new Error("No SSH client was found on this machine.");
    }

    const target = await resolveSshTarget(sshExecutable, payload);
    const hostLabel = target.alias || target.host;

    let stdout: string;
    try {
      const result = await runSshCommand(
        sshExecutable,
        target,
        buildInspectRemotePathCommand(target.remotePath)
      );
      stdout = result.stdout;
    } catch (error: unknown) {
      throw new Error(extractSshErrorMessage(error, `Unable to connect to ${target.user}@${hostLabel} over SSH.`));
    }

    const parsed = parseInspectRemotePathOutput(stdout);
    if (parsed.state !== "ok") {
      throw new Error(describeRemotePathError(parsed.state, target.remotePath, hostLabel));
    }
    if (!parsed.resolvedPath || parsed.resolvedPath === ".") {
      throw new Error(`Could not resolve the remote folder path on ${hostLabel}.`);
    }

    return {
      host: target.host,
      user: target.user,
      port: target.port,
      alias: target.alias,
      resolvedPath: parsed.resolvedPath,
      homeDirectory: parsed.homeDirectory,
      isGitRepository: parsed.isGitRepository
    };
  }

  async function testSshConnection(
    payload: SshConnectionTargetPayload
  ): Promise<TestSshConnectionResult> {
    const startedAt = nowMs();
    const sshExecutable = await deps.findSshExecutable();
    if (!sshExecutable) {
      return {
        ok: false,
        resolvedHost: payload.host.trim(),
        resolvedUser: payload.user?.trim() || null,
        resolvedPort: payload.port ?? null,
        homeDirectory: null,
        resolvedPath: null,
        pathExists: false,
        isDirectory: false,
        isGitRepository: false,
        latencyMs: Math.max(0, nowMs() - startedAt),
        message: "SSH client unavailable.",
        error: "No SSH client was found on this machine."
      };
    }

    let target: ResolvedSshTarget;
    try {
      target = await resolveSshTarget(sshExecutable, payload);
    } catch (error: unknown) {
      const message = extractSshErrorMessage(error, "Invalid SSH connection settings.");
      return {
        ok: false,
        resolvedHost: payload.host.trim(),
        resolvedUser: payload.user?.trim() || null,
        resolvedPort: payload.port ?? null,
        homeDirectory: null,
        resolvedPath: null,
        pathExists: false,
        isDirectory: false,
        isGitRepository: false,
        latencyMs: Math.max(0, nowMs() - startedAt),
        message: "Connection settings are incomplete.",
        error: message
      };
    }

    const hostLabel = target.alias || target.host;
    let stdout: string;
    try {
      const result = await runSshCommand(
        sshExecutable,
        target,
        buildInspectRemotePathCommand(target.remotePath)
      );
      stdout = result.stdout;
    } catch (error: unknown) {
      const detail = extractSshErrorMessage(error, `Unable to connect to ${target.user}@${hostLabel}.`);
      return {
        ok: false,
        resolvedHost: target.host,
        resolvedUser: target.user,
        resolvedPort: target.port,
        homeDirectory: null,
        resolvedPath: null,
        pathExists: false,
        isDirectory: false,
        isGitRepository: false,
        latencyMs: Math.max(0, nowMs() - startedAt),
        message: `Could not connect to ${target.user}@${hostLabel}.`,
        error: detail
      };
    }

    const latencyMs = Math.max(0, nowMs() - startedAt);
    const parsed = parseInspectRemotePathOutput(stdout);

    if (parsed.state !== "ok") {
      const pathError = describeRemotePathError(parsed.state, target.remotePath, hostLabel);
      return {
        ok: false,
        resolvedHost: target.host,
        resolvedUser: target.user,
        resolvedPort: target.port,
        homeDirectory: parsed.homeDirectory,
        resolvedPath: null,
        pathExists: parsed.state !== "missing",
        isDirectory: parsed.state === "no_access",
        isGitRepository: false,
        latencyMs,
        message: `Connected to ${target.user}@${hostLabel}, but the target folder could not be opened.`,
        error: pathError
      };
    }

    const resolvedPath = parsed.resolvedPath || parsed.homeDirectory;
    const summaryLabel = parsed.isGitRepository
      ? `Connected to ${target.user}@${hostLabel} · Git repository ready.`
      : `Connected to ${target.user}@${hostLabel} · Folder ready.`;

    return {
      ok: true,
      resolvedHost: target.host,
      resolvedUser: target.user,
      resolvedPort: target.port,
      homeDirectory: parsed.homeDirectory,
      resolvedPath,
      pathExists: true,
      isDirectory: true,
      isGitRepository: parsed.isGitRepository,
      latencyMs,
      message: summaryLabel,
      error: null
    };
  }

  async function listRemoteDirectories(
    payload: ListRemoteDirectoriesPayload
  ): Promise<ListRemoteDirectoriesResult> {
    const sshExecutable = await deps.findSshExecutable();
    if (!sshExecutable) {
      throw new Error("No SSH client was found on this machine.");
    }

    const target = await resolveSshTarget(sshExecutable, {
      ...payload,
      remotePath: payload.path ?? payload.remotePath ?? ""
    });
    const hostLabel = target.alias || target.host;
    const requestedPath = (payload.path ?? payload.remotePath ?? "").trim();

    let stdout: string;
    try {
      const result = await runSshCommand(
        sshExecutable,
        target,
        buildListRemoteDirectoriesCommand(requestedPath)
      );
      stdout = result.stdout;
    } catch (error: unknown) {
      throw new Error(extractSshErrorMessage(error, `Unable to browse folders on ${target.user}@${hostLabel}.`));
    }

    const parsed = parseListRemoteDirectoriesOutput(stdout);
    if (parsed.errorCode) {
      throw new Error(describeRemotePathError(parsed.errorCode, requestedPath, hostLabel));
    }
    if (!parsed.currentPath) {
      throw new Error(`Unable to read directory listing on ${hostLabel}.`);
    }

    const currentPath = parsed.currentPath;
    const parentPath = currentPath === "/" ? null : path.posix.dirname(currentPath);

    return {
      currentPath,
      parentPath,
      homeDirectory: parsed.homeDirectory,
      isGitRepository: parsed.isGitRepository,
      entries: buildDirectoryEntries(currentPath, parsed.entries)
    };
  }

  return {
    resolveAndVerifyRemoteDirectory,
    testSshConnection,
    listRemoteDirectories
  };
}

let defaultRemoteSshHelpers: ReturnType<typeof createRemoteSshHelpers> | null = null;

async function getDefaultRemoteSshHelpers() {
  if (!defaultRemoteSshHelpers) {
    const { findSshExecutable, resolveRemotePayload } = await import("../remoteMounts");
    defaultRemoteSshHelpers = createRemoteSshHelpers({
      execFileAsync: defaultExecFileAsync,
      buildProcessEnv,
      findSshExecutable,
      resolveRemotePayload
    });
  }
  return defaultRemoteSshHelpers;
}

export async function resolveAndVerifyRemoteDirectory(
  payload: SshConnectionTargetPayload
): Promise<VerifiedRemoteDirectory> {
  return (await getDefaultRemoteSshHelpers()).resolveAndVerifyRemoteDirectory(payload);
}

export async function testSshConnection(
  payload: SshConnectionTargetPayload
): Promise<TestSshConnectionResult> {
  return (await getDefaultRemoteSshHelpers()).testSshConnection(payload);
}

export async function listRemoteDirectories(
  payload: ListRemoteDirectoriesPayload
): Promise<ListRemoteDirectoriesResult> {
  return (await getDefaultRemoteSshHelpers()).listRemoteDirectories(payload);
}
