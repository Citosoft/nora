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
