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
  const snapshotSuffix = snapshotBuffer.slice(snapshotBuffer.length - maxOverlap);
  // KMP prefix function on liveTail[0..maxOverlap) finds the longest suffix of snapshotSuffix
  // that matches a prefix of liveTail in O(maxOverlap) time without per-iteration string slices.
  const prefix = new Int32Array(maxOverlap);
  let matched = 0;
  for (let i = 1; i < maxOverlap; i += 1) {
    while (matched > 0 && liveTail.charCodeAt(i) !== liveTail.charCodeAt(matched)) {
      matched = prefix[matched - 1];
    }
    if (liveTail.charCodeAt(i) === liveTail.charCodeAt(matched)) {
      matched += 1;
    }
    prefix[i] = matched;
  }

  let overlap = 0;
  for (let i = 0; i < maxOverlap; i += 1) {
    while (overlap > 0 && snapshotSuffix.charCodeAt(i) !== liveTail.charCodeAt(overlap)) {
      overlap = prefix[overlap - 1];
    }
    if (snapshotSuffix.charCodeAt(i) === liveTail.charCodeAt(overlap)) {
      overlap += 1;
    }
  }

  if (overlap > 0) {
    return `${snapshotBuffer}${liveTail.slice(overlap)}`;
  }

  return `${snapshotBuffer}${liveTail}`;
}
