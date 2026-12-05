import { spawn } from "node:child_process";
import type { ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import { RequestError } from "@agentclientprotocol/sdk";
import type { CreateTerminalRequest, CreateTerminalResponse, KillTerminalRequest, KillTerminalResponse, ReleaseTerminalRequest, ReleaseTerminalResponse, TerminalExitStatus, TerminalOutputRequest, TerminalOutputResponse, WaitForTerminalExitRequest, WaitForTerminalExitResponse } from "@agentclientprotocol/sdk";
import type { AcpTerminalManagerOptions, AcpTerminalSnapshot } from "@main/types/execution/acp.types";
import { commandLaunch } from "@main/helpers/commandLaunch";
import { resolveContainedPath } from "./filesystem";

const DEFAULT_OUTPUT_BYTE_LIMIT = 1_048_576;
const DEFAULT_KILL_GRACE_MS = 2_000;

/**
 * Bounded UTF-8 tail buffer for ACP terminal output. When `limitBytes` is exceeded,
 * bytes are dropped from the start and trimmed forward to the next valid UTF-8 character boundary.
 */
export class AcpTerminalBuffer {
  private buffer: Buffer = Buffer.alloc(0);
  private wasTruncated = false;

  constructor(private readonly limitBytes: number) {}

  append(chunk: Buffer | string): void {
    const incoming = typeof chunk === "string" ? Buffer.from(chunk, "utf8") : chunk;
    if (incoming.length === 0) return;
    if (this.limitBytes <= 0) {
      this.wasTruncated = true;
      this.buffer = Buffer.alloc(0);
      return;
    }
    const combined = this.buffer.length > 0 ? Buffer.concat([this.buffer, incoming]) : incoming;
    if (combined.length <= this.limitBytes) {
      this.buffer = combined;
      return;
    }
    this.wasTruncated = true;
    let start = combined.length - this.limitBytes;
    // Skip UTF-8 continuation bytes (10xxxxxx) so truncation always lands on a character boundary.
    while (start < combined.length && (combined[start] & 0xc0) === 0x80) start++;
    this.buffer = Buffer.from(combined.subarray(start));
  }

  read(): { output: string; truncated: boolean } {
    return { output: this.buffer.toString("utf8"), truncated: this.wasTruncated };
  }
}

interface ManagedTerminal {
  sessionId: string;
  terminalId: string;
  child: ChildProcess;
  buffer: AcpTerminalBuffer;
  exitStatus: TerminalExitStatus | null;
  exited: Promise<TerminalExitStatus>;
  killTimer: ReturnType<typeof setTimeout> | null;
}

/** Manages client-hosted ACP terminals scoped by session, with bounded output and full lifecycle cleanup. */
export class AcpTerminalManager {
  private readonly terminals = new Map<string, ManagedTerminal>();
  private readonly releasedOutputs = new Map<string, string>();
  private readonly defaultOutputByteLimit: number;
  private readonly killGraceMs: number;
  private readonly onOutput?: (sessionId: string, terminalId: string) => void;

  constructor(options: AcpTerminalManagerOptions = {}) {
    this.defaultOutputByteLimit = options.defaultOutputByteLimit ?? DEFAULT_OUTPUT_BYTE_LIMIT;
    this.killGraceMs = options.killGraceMs ?? DEFAULT_KILL_GRACE_MS;
    this.onOutput = options.onOutput;
  }

  private key(sessionId: string, terminalId: string): string {
    return `${sessionId}\0${terminalId}`;
  }

  private requireTerminal(sessionId: string, terminalId: string): ManagedTerminal {
    const terminal = this.terminals.get(this.key(sessionId, terminalId));
    if (!terminal) throw RequestError.resourceNotFound(terminalId);
    return terminal;
  }

  async create(workspaceRoot: string, request: CreateTerminalRequest): Promise<CreateTerminalResponse> {
    const cwd = request.cwd
      ? await resolveContainedPath(workspaceRoot, request.cwd, "read")
      : workspaceRoot;
    const launch = commandLaunch(request.command, request.args ?? []);
    const env: NodeJS.ProcessEnv = { ...process.env };
    for (const entry of request.env ?? []) env[entry.name] = entry.value;

    const child = spawn(launch.command, launch.args, {
      cwd,
      env,
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
      windowsVerbatimArguments: launch.windowsVerbatimArguments
    });

    const limitBytes = request.outputByteLimit != null && Number.isFinite(request.outputByteLimit)
      ? Math.max(0, Math.floor(request.outputByteLimit))
      : this.defaultOutputByteLimit;
    const buffer = new AcpTerminalBuffer(limitBytes);
    const terminalId = `term-${randomUUID()}`;

    let resolveExit!: (status: TerminalExitStatus) => void;
    const exited = new Promise<TerminalExitStatus>((resolve) => { resolveExit = resolve; });
    const record: ManagedTerminal = { sessionId: request.sessionId, terminalId, child, buffer, exitStatus: null, exited, killTimer: null };

    const settle = (status: TerminalExitStatus): void => {
      if (record.exitStatus !== null) return;
      if (record.killTimer) { clearTimeout(record.killTimer); record.killTimer = null; }
      record.exitStatus = status;
      resolveExit(status);
      this.onOutput?.(request.sessionId, terminalId);
    };

    const onChunk = (chunk: Buffer): void => {
      buffer.append(chunk);
      this.onOutput?.(request.sessionId, terminalId);
    };
    child.stdout?.on("data", onChunk);
    child.stderr?.on("data", onChunk);
    child.once("exit", (code, signal) => settle({ exitCode: code ?? null, signal: signal ?? null }));
    child.once("error", (error) => {
      buffer.append(`${error.message}\n`);
      settle({ exitCode: 1, signal: null });
    });

    this.terminals.set(this.key(request.sessionId, terminalId), record);
    return { terminalId };
  }

  output(request: TerminalOutputRequest): TerminalOutputResponse {
    const terminal = this.requireTerminal(request.sessionId, request.terminalId);
    const { output, truncated } = terminal.buffer.read();
    return { output, truncated, ...(terminal.exitStatus ? { exitStatus: terminal.exitStatus } : {}) };
  }

  async waitForExit(request: WaitForTerminalExitRequest, signal: AbortSignal): Promise<WaitForTerminalExitResponse> {
    const terminal = this.requireTerminal(request.sessionId, request.terminalId);
    if (terminal.exitStatus) return { exitCode: terminal.exitStatus.exitCode ?? null, signal: terminal.exitStatus.signal ?? null };
    if (signal.aborted) throw RequestError.requestCancelled();
    const status = await new Promise<TerminalExitStatus>((resolve, reject) => {
      const onAbort = (): void => reject(RequestError.requestCancelled());
      signal.addEventListener("abort", onAbort, { once: true });
      void terminal.exited.then((result) => {
        signal.removeEventListener("abort", onAbort);
        resolve(result);
      });
    });
    return { exitCode: status.exitCode ?? null, signal: status.signal ?? null };
  }

  kill(request: KillTerminalRequest): KillTerminalResponse {
    const terminal = this.requireTerminal(request.sessionId, request.terminalId);
    this.terminateProcess(terminal);
    return {};
  }

  release(request: ReleaseTerminalRequest): ReleaseTerminalResponse {
    const lookupKey = this.key(request.sessionId, request.terminalId);
    const terminal = this.requireTerminal(request.sessionId, request.terminalId);
    this.releasedOutputs.set(lookupKey, terminal.buffer.read().output);
    this.terminateProcess(terminal);
    this.terminals.delete(lookupKey);
    return {};
  }

  /** Reads output for a live or recently-released terminal in `sessionId` for timeline tool rendering. */
  readOutput(sessionId: string, terminalId: string): string | null {
    const lookupKey = this.key(sessionId, terminalId);
    const live = this.terminals.get(lookupKey);
    if (live) return live.buffer.read().output;
    return this.releasedOutputs.get(lookupKey) ?? null;
  }

  snapshot(sessionId: string, terminalId: string): AcpTerminalSnapshot | null {
    const live = this.terminals.get(this.key(sessionId, terminalId));
    if (!live) return null;
    const { output, truncated } = live.buffer.read();
    return { output, truncated, exitStatus: live.exitStatus };
  }

  releaseSession(sessionId: string): void {
    const prefix = `${sessionId}\0`;
    for (const [lookupKey, terminal] of this.terminals) {
      if (!lookupKey.startsWith(prefix)) continue;
      this.terminateProcess(terminal);
      this.terminals.delete(lookupKey);
    }
    for (const lookupKey of this.releasedOutputs.keys()) {
      if (lookupKey.startsWith(prefix)) this.releasedOutputs.delete(lookupKey);
    }
  }

  releaseAll(): void {
    for (const terminal of this.terminals.values()) this.terminateProcess(terminal);
    this.terminals.clear();
    this.releasedOutputs.clear();
  }

  private terminateProcess(terminal: ManagedTerminal): void {
    if (terminal.exitStatus !== null) return;
    const { child } = terminal;
    if (child.exitCode !== null || child.signalCode !== null) return;
    try { child.kill("SIGTERM"); } catch { /* already exited */ }
    if (!terminal.killTimer) {
      terminal.killTimer = setTimeout(() => {
        terminal.killTimer = null;
        if (child.exitCode === null && child.signalCode === null) {
          try { child.kill("SIGKILL"); } catch { /* already exited */ }
        }
      }, this.killGraceMs);
      terminal.killTimer.unref();
    }
  }
}
