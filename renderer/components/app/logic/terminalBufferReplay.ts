export function shouldApplyTerminalBufferReplay(
  liveEventCountAtRequestStart: number,
  currentLiveEventCount: number
): boolean {
  return currentLiveEventCount === liveEventCountAtRequestStart;
}

/**
 * Merges a fetched replay snapshot with live output chunks that arrived while the
 * snapshot request was in flight, avoiding duplicating an overlapping suffix.
 */
export function mergeTerminalReplayBuffer(snapshotBuffer: string, inFlightLiveChunks: readonly string[]): string {
  if (!inFlightLiveChunks.length) {
    return snapshotBuffer;
  }

  const liveTail = inFlightLiveChunks.join("");
  if (!snapshotBuffer) {
    return liveTail;
  }
  if (!liveTail || snapshotBuffer.endsWith(liveTail)) {
    return snapshotBuffer;
  }

  const maxOverlap = Math.min(snapshotBuffer.length, liveTail.length);
  for (let overlap = maxOverlap; overlap > 0; overlap -= 1) {
    if (snapshotBuffer.endsWith(liveTail.slice(0, overlap))) {
      return `${snapshotBuffer}${liveTail.slice(overlap)}`;
    }
  }

  return `${snapshotBuffer}${liveTail}`;
}
