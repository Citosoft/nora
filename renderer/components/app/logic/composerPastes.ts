import type { ComposerPaste, ComposerSnapshot } from "@/components/app/types/composerEditor.types";

export const LARGE_PASTE_THRESHOLD = 1_000;

function pasteCount(source: string): number {
  if (source.length < LARGE_PASTE_THRESHOLD) return 0;
  let count = 0;
  for (const _character of source) count++;
  return count >= LARGE_PASTE_THRESHOLD ? count : 0;
}

/** Editing offsets are always outside atomic pills. Keep identical adjacent pastes distinct by position. */
export function replaceComposerRange(snapshot: ComposerSnapshot, start: number, end: number, pasted = ""): ComposerSnapshot {
  const delta = pasted.length - (end - start);
  const pastes = snapshot.pastes.filter((paste) => paste.end <= start);
  const count = pasteCount(pasted);
  if (count) pastes.push({ start, end: start + pasted.length, count });
  for (const paste of snapshot.pastes) {
    if (paste.start >= end) pastes.push({ ...paste, start: paste.start + delta, end: paste.end + delta });
  }
  return { text: snapshot.text.slice(0, start) + pasted + snapshot.text.slice(end), pastes };
}

/** External edits (mention completion, dictation) can keep pills in the unchanged prefix or suffix. */
export function updateComposerText(snapshot: ComposerSnapshot, text: string): ComposerSnapshot {
  if (!snapshot.pastes.length || !text) return { text, pastes: [] };
  const previous = snapshot.text;
  const delta = text.length - previous.length;
  let prefix = 0;
  while (prefix < Math.min(text.length, previous.length) && text[prefix] === previous[prefix]) prefix++;
  let suffix = previous.length;
  while (suffix > prefix && suffix + delta > prefix && previous[suffix - 1] === text[suffix + delta - 1]) suffix--;
  const pastes: ComposerPaste[] = [];
  for (const paste of snapshot.pastes) {
    if (paste.end <= prefix) pastes.push(paste);
    else if (paste.start >= suffix) pastes.push({ ...paste, start: paste.start + delta, end: paste.end + delta });
  }
  return { text, pastes };
}

export function samePastes(left: readonly ComposerPaste[], right: readonly ComposerPaste[]): boolean {
  return left.length === right.length && left.every(({ start, end }, i) => start === right[i].start && end === right[i].end);
}
