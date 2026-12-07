/** Narrow, clean glyph set used for the sidebar hover-preview cipher scramble. */
const SCRAMBLE_GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789/_-+*#%&";

export const SIDEBAR_SCRAMBLE_IN_DURATION_MS = 280;
export const SIDEBAR_SCRAMBLE_OUT_DURATION_MS = 220;
export const SIDEBAR_SCRAMBLE_TICK_MS = 32;

function isScramblableChar(char: string): boolean {
  return !/\s/.test(char);
}

function pickGlyph(index: number, tick: number, seed: number): string {
  const hash = Math.abs((seed * 31 + index * 17 + tick * 13) | 0);
  return SCRAMBLE_GLYPHS[hash % SCRAMBLE_GLYPHS.length] ?? "#";
}

/**
 * Computes one frame of a character/glyph cipher scramble for a text label.
 * Preserves whitespace and string length; resolves cleanly to `original` when complete.
 */
export function scrambleTextFrame(
  original: string,
  progress: number,
  direction: "in" | "out",
  tick: number,
  seed: number
): string {
  if (!original) return original;
  const clamped = Math.max(0, Math.min(1, progress));
  if (direction === "in" && clamped >= 1) return original;
  if (direction === "out" && clamped <= 0) return original;

  const length = original.length;
  const denom = Math.max(1, length);
  let result = "";

  for (let i = 0; i < length; i += 1) {
    const char = original[i] ?? "";
    if (!isScramblableChar(char)) {
      result += char;
      continue;
    }

    if (direction === "in") {
      // Progressive left-to-right decode wave: earlier characters lock in first.
      const lockAt = (i / denom) * 0.65 + 0.25;
      result += clamped >= lockAt ? char : pickGlyph(i, tick, seed);
    } else {
      // Progressive right-to-left scramble wave on exit.
      const scrambleAt = ((length - 1 - i) / denom) * 0.65;
      result += clamped >= scrambleAt ? pickGlyph(i, tick, seed) : char;
    }
  }

  return result;
}
