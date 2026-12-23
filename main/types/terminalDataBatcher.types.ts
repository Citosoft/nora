export interface TerminalDataBatcherOptions {
  flush: (sessionId: string, data: string) => void;
  intervalMs?: number;
  maxBufferedChars?: number;
}

export interface TerminalDataBatcher {
  push: (sessionId: string, chunk: string) => void;
  flushAll: () => void;
  dispose: () => void;
}

/** One session's pacing window: output held until the timer ends. */
export interface TerminalDataWindow {
  chunks: string[];
  length: number;
  timer: ReturnType<typeof setTimeout>;
}
