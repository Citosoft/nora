export const MAX_TERMINAL_OUTPUT_CHARS = 200_000;
const TERMINAL_METADATA_SCAN_CUE_REGEX = /\r|\n|https?:\/\/|localhost|127\.0\.0\.1|0\.0\.0\.0|:\d{2,5}/i;
const TERMINAL_URL_OR_PORT_CUE_REGEX = /https?:\/\/|localhost|127\.0\.0\.1|0\.0\.0\.0|:\d{2,5}/i;

export class TerminalOutputRingBuffer {
  private chunks: string[] = [];
  private totalLength = 0;

  constructor(private readonly maxChars = MAX_TERMINAL_OUTPUT_CHARS) {}

  append(chunk: string): void {
    if (!chunk) {
      return;
    }
    if (chunk.length >= this.maxChars) {
      const trimmed = chunk.slice(chunk.length - this.maxChars);
      this.chunks = [trimmed];
      this.totalLength = trimmed.length;
      return;
    }

    this.chunks.push(chunk);
    this.totalLength += chunk.length;

    while (this.totalLength > this.maxChars && this.chunks.length > 0) {
      const overflow = this.totalLength - this.maxChars;
      const head = this.chunks[0];
      if (head.length <= overflow) {
        this.chunks.shift();
        this.totalLength -= head.length;
      } else {
        this.chunks[0] = head.slice(overflow);
        this.totalLength -= overflow;
      }
    }
  }

  set(value: string): void {
    if (!value) {
      this.clear();
      return;
    }
    const capped = value.length <= this.maxChars ? value : value.slice(value.length - this.maxChars);
    this.chunks = [capped];
    this.totalLength = capped.length;
  }

  clear(): void {
    this.chunks = [];
    this.totalLength = 0;
  }

  get length(): number {
    return this.totalLength;
  }

  getTail(maxChars: number): string {
    if (maxChars <= 0 || this.totalLength === 0) {
      return "";
    }
    if (this.chunks.length === 1) {
      const only = this.chunks[0];
      return only.length <= maxChars ? only : only.slice(only.length - maxChars);
    }

    const parts: string[] = [];
    let remaining = maxChars;
    for (let index = this.chunks.length - 1; index >= 0 && remaining > 0; index -= 1) {
      const piece = this.chunks[index];
      if (piece.length <= remaining) {
        parts.push(piece);
        remaining -= piece.length;
      } else {
        parts.push(piece.slice(piece.length - remaining));
        remaining = 0;
      }
    }
    parts.reverse();
    return parts.join("");
  }

  toString(): string {
    if (this.totalLength === 0) {
      return "";
    }
    if (this.chunks.length === 1) {
      return this.chunks[0];
    }
    const joined = this.chunks.join("");
    this.chunks = [joined];
    this.totalLength = joined.length;
    return joined;
  }
}

export function capTerminalOutput(value: string): string {
  if (value.length <= MAX_TERMINAL_OUTPUT_CHARS) {
    return value;
  }
  return value.slice(value.length - MAX_TERMINAL_OUTPUT_CHARS);
}

export function shouldRescanTerminalMetadata(chunk: string): boolean {
  return TERMINAL_METADATA_SCAN_CUE_REGEX.test(chunk);
}

export function hasTerminalUrlOrPortCue(chunk: string): boolean {
  return TERMINAL_URL_OR_PORT_CUE_REGEX.test(chunk);
}

export function shouldRescanTerminalLastLine(chunk: string): boolean {
  return chunk.includes("\n") || chunk.includes("\r");
}

export function shouldPublishThrottledTerminalStateUpdate(args: {
  now: number;
  lastUpdatedAt: number;
  intervalMs: number;
  hasCriticalChange: boolean;
}): boolean {
  if (args.hasCriticalChange) {
    return true;
  }
  return args.now - args.lastUpdatedAt >= args.intervalMs;
}

