import type {
  TerminalDataBatcher,
  TerminalDataBatcherOptions,
  TerminalDataWindow
} from "@main/types/terminalDataBatcher.types";

const DEFAULT_INTERVAL_MS = 16;
const DEFAULT_MAX_BUFFERED_CHARS = 65_536;
/** Larger chunks are usually the start of a screen redraw, which looks better sent whole. */
const MAX_IMMEDIATE_CHARS = 256;

/**
 * Coalesces rapid PTY output per session into frame-paced IPC batches so noisy builds do not flood Electron IPC.
 * A small chunk from a quiet session, such as the echo of a keystroke, is sent at once instead of waiting a frame.
 */
export function createTerminalDataBatcher({
  flush,
  intervalMs = DEFAULT_INTERVAL_MS,
  maxBufferedChars = DEFAULT_MAX_BUFFERED_CHARS
}: TerminalDataBatcherOptions): TerminalDataBatcher {
  const windows = new Map<string, TerminalDataWindow>();

  const openWindow = (sessionId: string, chunks: string[]): void => {
    const timer = setTimeout(() => closeWindow(sessionId), intervalMs);
    timer.unref?.();
    windows.set(sessionId, { chunks, length: chunks.reduce((total, chunk) => total + chunk.length, 0), timer });
  };

  const send = (sessionId: string, chunks: string[]): void => {
    if (chunks.length) flush(sessionId, chunks.length === 1 ? chunks[0] : chunks.join(""));
  };

  const closeWindow = (sessionId: string): void => {
    const current = windows.get(sessionId);
    if (!current) return;
    clearTimeout(current.timer);
    windows.delete(sessionId);
    // Output that keeps coming stays paced: only a full quiet window makes the next chunk immediate again.
    if (current.chunks.length) openWindow(sessionId, []);
    send(sessionId, current.chunks);
  };

  const push = (sessionId: string, chunk: string): void => {
    if (!chunk) return;
    const current = windows.get(sessionId);
    if (!current) {
      const immediate = chunk.length <= MAX_IMMEDIATE_CHARS || chunk.length >= maxBufferedChars;
      openWindow(sessionId, immediate ? [] : [chunk]);
      if (immediate) flush(sessionId, chunk);
      return;
    }
    current.chunks.push(chunk);
    current.length += chunk.length;
    if (current.length >= maxBufferedChars) closeWindow(sessionId);
  };

  const flushAll = (): void => {
    for (const sessionId of [...windows.keys()]) closeWindow(sessionId);
  };

  const dispose = (): void => {
    for (const { timer } of windows.values()) clearTimeout(timer);
    windows.clear();
  };

  return { push, flushAll, dispose };
}
