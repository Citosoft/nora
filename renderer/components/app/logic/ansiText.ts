import type { AnsiColor, AnsiSegment } from "@/components/app/types/ansiText.types";

const ANSI_SEQUENCE = /\x1b\[([0-9;?]*)([A-Za-z])/g;
const BASE_COLORS: readonly AnsiColor[] = ["black", "red", "green", "yellow", "blue", "magenta", "cyan", "white"];

export function stripAnsiText(text: string): string {
  return text.replace(ANSI_SEQUENCE, "");
}

/** Approximates 256-colour codes onto the base palette so CI tools that use them still read sensibly. */
function colorFrom256(code: number): AnsiColor | null {
  if (code < 16) return BASE_COLORS[code % 8] ?? null;
  return null;
}

/**
 * Splits terminal text into styled runs. Only SGR styling (colour, bold, dim) is honoured; cursor and erase
 * sequences are dropped, which is all CI logs need.
 */
export function parseAnsiSegments(text: string): AnsiSegment[] {
  const segments: AnsiSegment[] = [];
  let color: AnsiColor | null = null;
  let bold = false;
  let dim = false;
  let last = 0;

  const push = (chunk: string) => {
    if (!chunk) return;
    const previous = segments[segments.length - 1];
    if (previous && previous.color === color && previous.bold === bold && previous.dim === dim) {
      previous.text += chunk;
    } else {
      segments.push({ text: chunk, color, bold, dim });
    }
  };

  for (const match of text.matchAll(ANSI_SEQUENCE)) {
    push(text.slice(last, match.index));
    last = (match.index ?? 0) + match[0].length;
    if (match[2] !== "m") continue;
    const codes = (match[1] || "0").split(";").map((part) => Number(part || "0"));
    for (let index = 0; index < codes.length; index += 1) {
      const code = codes[index] ?? 0;
      if (code === 0) { color = null; bold = false; dim = false; }
      else if (code === 1) bold = true;
      else if (code === 2) dim = true;
      else if (code === 22) { bold = false; dim = false; }
      else if (code === 39) color = null;
      else if (code >= 30 && code <= 37) color = BASE_COLORS[code - 30] ?? null;
      else if (code >= 90 && code <= 97) color = BASE_COLORS[code - 90] ?? null;
      else if (code === 38) {
        const mode = codes[index + 1];
        if (mode === 5) { color = colorFrom256(codes[index + 2] ?? -1); index += 2; }
        else if (mode === 2) { color = null; index += 4; }
      } else if (code === 48) {
        const mode = codes[index + 1];
        index += mode === 5 ? 2 : mode === 2 ? 4 : 0;
      }
    }
  }
  push(text.slice(last));
  return segments;
}
