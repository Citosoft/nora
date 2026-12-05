import { randomUUID } from "node:crypto";
import { redactSecrets } from "./redaction";
import type { SecretCommandResult, SecretCommandRunner, SecretJobWaitOutcome, SecretRunProgress, TrackedSecretJob } from "@main/types/secrets/secrets.types";

const MAX_BUFFER_CHARS = 512 * 1024;
const COMPLETED_JOB_TTL_MS = 30 * 60_000;
const MAX_JOBS = 64;
const PROGRESS_HEARTBEAT_MS = 5_000;
const PROGRESS_THROTTLE_MS = 1_000;
const STOP_GRACE_MS = 3_000;

function latestLine(redactedOutput: string): string | null {
  const lines = redactedOutput.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const last = lines.at(-1);
  return last ? last.slice(0, 240) : null;
}

/**
 * Tracks approved secret commands in memory so long-running processes can stream redacted progress and outlive a single
 * MCP tool request without risking client-side HTTP/MCP timeouts.
 */
export function createSecretJobManager(runCommand: SecretCommandRunner) {
  const jobs = new Map<string, TrackedSecretJob>();

  const prune = (): void => {
    const cutoff = Date.now() - COMPLETED_JOB_TTL_MS;
    for (const [id, job] of jobs) {
      if (job.finishedAt !== null && job.finishedAt < cutoff) jobs.delete(id);
    }
    if (jobs.size <= MAX_JOBS) return;
    for (const [id, job] of jobs) {
      if (jobs.size <= MAX_JOBS) break;
      if (job.finishedAt !== null) jobs.delete(id);
    }
  };

  const getOwned = (jobId: string, conversationId: string): TrackedSecretJob => {
    prune();
    const job = jobs.get(jobId);
    if (!job || job.conversationId !== conversationId) {
      throw new Error(`No secret command job with id "${jobId}" was found for this thread.`);
    }
    return job;
  };

  const start = (conversationId: string, input: { command: string; cwd: string; timeoutMs: number }, values: ReadonlyMap<string, string>): TrackedSecretJob => {
    prune();
    const id = randomUUID();
    const controller = new AbortController();
    const job: TrackedSecretJob = {
      id,
      conversationId,
      startedAt: Date.now(),
      finishedAt: null,
      controller,
      values,
      rawOutput: "",
      result: null,
      error: null,
      done: Promise.resolve(),
      listeners: new Set()
    };
    const appendOutput = (chunk: string): void => {
      job.rawOutput += chunk;
      if (job.rawOutput.length > MAX_BUFFER_CHARS) job.rawOutput = job.rawOutput.slice(-MAX_BUFFER_CHARS);
      for (const listener of job.listeners) listener();
    };
    job.done = runCommand({
      command: input.command,
      cwd: input.cwd,
      env: Object.fromEntries(values),
      timeoutMs: input.timeoutMs,
      signal: controller.signal,
      onOutput: appendOutput
    }).then((result) => {
      job.result = result;
      job.finishedAt = Date.now();
    }, (error: unknown) => {
      job.error = error instanceof Error ? error : new Error(String(error));
      job.finishedAt = Date.now();
    });
    jobs.set(id, job);
    return job;
  };

  const wait = async (
    job: TrackedSecretJob,
    waitMs: number,
    signal: AbortSignal,
    onProgress?: (progress: SecretRunProgress) => void
  ): Promise<SecretJobWaitOutcome> => {
    const finishIfReady = (): SecretJobWaitOutcome | null => {
      if (job.error) throw job.error;
      if (!job.result) return null;
      return {
        kind: "ran",
        exitCode: job.result.exitCode,
        timedOut: job.result.timedOut,
        output: redactSecrets(job.result.output, job.values)
      };
    };

    const immediate = finishIfReady();
    if (immediate) return immediate;

    let lastProgressAt = 0;
    let lastLineSent: string | null = null;
    const emitProgress = (forceHeartbeat: boolean): void => {
      if (!onProgress) return;
      const now = Date.now();
      if (!forceHeartbeat && now - lastProgressAt < PROGRESS_THROTTLE_MS) return;
      const elapsedMs = now - job.startedAt;
      const elapsedSec = Math.max(1, Math.round(elapsedMs / 1000));
      const redacted = redactSecrets(job.rawOutput, job.values);
      const line = latestLine(redacted);
      if (!forceHeartbeat && (!line || line === lastLineSent)) return;
      lastProgressAt = now;
      if (line) lastLineSent = line;
      onProgress({
        elapsedMs,
        message: line ? `[${elapsedSec}s] ${line}` : `Still running (${elapsedSec}s elapsed)…`
      });
    };

    const onChunk = (): void => emitProgress(false);
    job.listeners.add(onChunk);
    const heartbeat = onProgress ? setInterval(() => emitProgress(true), PROGRESS_HEARTBEAT_MS) : null;
    heartbeat?.unref();

    let waitTimer: ReturnType<typeof setTimeout> | undefined;
    let onAbort: (() => void) | undefined;
    try {
      await Promise.race([
        job.done,
        new Promise<void>((resolve) => {
          waitTimer = setTimeout(resolve, Math.max(1, waitMs));
          waitTimer.unref();
        }),
        new Promise<void>((resolve) => {
          if (signal.aborted) { resolve(); return; }
          onAbort = () => resolve();
          signal.addEventListener("abort", onAbort, { once: true });
        })
      ]);
    } finally {
      job.listeners.delete(onChunk);
      if (heartbeat) clearInterval(heartbeat);
      if (waitTimer) clearTimeout(waitTimer);
      if (onAbort) signal.removeEventListener("abort", onAbort);
    }

    const completed = finishIfReady();
    if (completed) return completed;
    return {
      kind: "running",
      jobId: job.id,
      output: redactSecrets(job.rawOutput, job.values),
      elapsedMs: Date.now() - job.startedAt
    };
  };

  const stop = async (jobId: string, conversationId: string): Promise<SecretCommandResult> => {
    const job = getOwned(jobId, conversationId);
    if (!job.result && !job.error) {
      job.controller.abort();
      let timer: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([
        job.done,
        new Promise<void>((resolve) => { timer = setTimeout(resolve, STOP_GRACE_MS); timer.unref(); })
      ]).finally(() => { if (timer) clearTimeout(timer); });
    }
    if (job.error) throw job.error;
    if (job.result) {
      return {
        exitCode: job.result.exitCode,
        timedOut: job.result.timedOut,
        output: redactSecrets(job.result.output, job.values)
      };
    }
    return {
      exitCode: null,
      timedOut: false,
      output: redactSecrets(job.rawOutput, job.values)
    };
  };

  return {
    start,
    wait,
    waitById: (jobId: string, conversationId: string, waitMs: number, signal: AbortSignal, onProgress?: (progress: SecretRunProgress) => void) =>
      wait(getOwned(jobId, conversationId), waitMs, signal, onProgress),
    stop
  };
}
