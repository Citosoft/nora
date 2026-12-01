import type {
  TerminalDataBatcher,
  TerminalDataBatcherOptions
} from "@main/types/terminalDataBatcher.types";

const DEFAULT_INTERVAL_MS = 16;
const DEFAULT_MAX_BUFFERED_CHARS = 65_536;

/**
 * Coalesces rapid PTY output chunks per session into frame-paced IPC batches so noisy
 * builds do not flood Electron IPC while keeping interactive typing responsive.
 */
export function createTerminalDataBatcher({
  flush,
  intervalMs = DEFAULT_INTERVAL_MS,
  maxBufferedChars = DEFAULT_MAX_BUFFERED_CHARS
}: TerminalDataBatcherOptions): TerminalDataBatcher {
  const pending = new Map<string, string[]>();
  const pendingLength = new Map<string, number>();
  let timer: ReturnType<typeof setTimeout> | null = null;

  const flushSession = (sessionId: string): void => {
    const chunks = pending.get(sessionId);
    if (!chunks || !chunks.length) return;
    pending.delete(sessionId);
    pendingLength.delete(sessionId);
    flush(sessionId, chunks.length === 1 ? chunks[0] : chunks.join(""));
  };

  const flushAll = (): void => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    if (!pending.size) return;
    const entries = [...pending.entries()];
    pending.clear();
    pendingLength.clear();
    for (const [sessionId, chunks] of entries) {
      if (!chunks.length) continue;
      flush(sessionId, chunks.length === 1 ? chunks[0] : chunks.join(""));
    }
  };

  const push = (sessionId: string, chunk: string): void => {
    if (!chunk) return;
    const chunks = pending.get(sessionId);
    const nextLength = (pendingLength.get(sessionId) ?? 0) + chunk.length;
    if (chunks) chunks.push(chunk);
    else pending.set(sessionId, [chunk]);
    pendingLength.set(sessionId, nextLength);

    if (nextLength >= maxBufferedChars) {
      flushSession(sessionId);
      if (!pending.size && timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
      return;
    }

    if (timer === null) {
      timer = setTimeout(flushAll, intervalMs);
      timer.unref?.();
    }
  };

  const dispose = (): void => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    pending.clear();
    pendingLength.clear();
  };

  return { push, flushAll, dispose };
}
