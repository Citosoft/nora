import assert from "node:assert/strict";
import test from "node:test";
import { adjacentComposerPill, moveComposerHistory, recordComposerHistory, snapComposerOffset, splitComposerContent } from "@/components/app/logic/composerContent";
import { LARGE_PASTE_THRESHOLD, replaceComposerRange, updateComposerText } from "@/components/app/logic/composerPastes";
import { activeComposerToken } from "@/components/app/logic/composerTokens";
import type { ComposerSnapshot } from "@/components/app/types/composerEditor.types";

const empty: ComposerSnapshot = { text: "", pastes: [] };
const block = "x".repeat(LARGE_PASTE_THRESHOLD);

test("the inclusive threshold applies to each paste in Unicode code points, never to typing or the combined draft", () => {
  const short = "🦊".repeat(LARGE_PASTE_THRESHOLD - 1);
  const first = replaceComposerRange(empty, 0, 0, short);
  assert.deepEqual(first, { text: short, pastes: [] });
  assert.deepEqual(replaceComposerRange(first, 0, 0, short).pastes, []);
  assert.deepEqual(updateComposerText(empty, block).pastes, []);
  for (const count of [LARGE_PASTE_THRESHOLD, LARGE_PASTE_THRESHOLD + 1]) {
    const source = "🦊".repeat(count);
    const pasted = replaceComposerRange(empty, 0, 0, source);
    assert.deepEqual(pasted.pastes, [{ start: 0, end: source.length, count }]);
    assert.equal(snapComposerOffset(source, source.length - 1, [], pasted.pastes), source.length);
  }
});

test("selection replacement, typing and multiple pastes preserve source order and formatting without parsing inside pills", () => {
  const left = "  \t" + block + "\r\n @Ada";
  const right = "\n" + block + '\n[#42](https://github.com/team/repo/issues/42 "nora-issue:github")\n';
  const mentions = [{ id: "ada", name: "Ada", icon: null }];
  const first = replaceComposerRange({ text: "replace this", pastes: [] }, 0, 12, left);
  assert.equal(activeComposerToken(first.text, first.text.length, "@", first.pastes), null);
  const typed = updateComposerText(first, left + " then @Ada ");
  const next = replaceComposerRange(typed, typed.text.length, typed.text.length, right);
  const parts = splitComposerContent(next.text, mentions, next.pastes);
  assert.deepEqual(parts.map((part) => part.kind), ["paste", "text", "mention", "text", "paste"]);
  assert.equal(parts.map((part) => part.source).join(""), left + " then @Ada " + right);
  const replaced = replaceComposerRange(next, 0, left.length, "short");
  assert.equal(replaced.text, "short then @Ada " + right);
  assert.equal(replaced.pastes[0].start, "short then @Ada ".length);
});

test("adjacent identical pastes are independently removable by position, including after undo and redo", () => {
  const first = replaceComposerRange({ text: "ab", pastes: [] }, 1, 1, block);
  const middle = 1 + block.length;
  const both = replaceComposerRange(first, middle, middle, block);
  assert.deepEqual(adjacentComposerPill(both.text, middle, -1, [], both.pastes), { start: 1, end: middle });
  assert.deepEqual(adjacentComposerPill(both.text, middle, 1, [], both.pastes), { start: middle, end: middle + block.length });
  assert.deepEqual(replaceComposerRange(both, 1, middle), first);
  assert.deepEqual(replaceComposerRange(both, middle, middle + block.length), first);
  const removed = replaceComposerRange(both, 1, middle + block.length);
  assert.deepEqual(removed, { text: "ab", pastes: [] });
  const history = recordComposerHistory({ values: [both], index: 0 }, removed);
  const undo = moveComposerHistory(history, -1);
  assert.deepEqual(undo.values[undo.index], both);
  const redo = moveComposerHistory(undo, 1);
  assert.deepEqual(redo.values[redo.index], removed);
});

test("external edits retain untouched pastes, while pasting over identical typed text records a new projection", () => {
  const typed = updateComposerText(empty, block);
  const pasted = replaceComposerRange(typed, 0, block.length, block);
  const history = recordComposerHistory({ values: [typed], index: 0 }, pasted);
  assert.equal(history.index, 1);
  const before = updateComposerText(pasted, "prefix " + block);
  assert.equal(before.pastes[0].start, 7);
  assert.deepEqual(updateComposerText(before, "another draft").pastes, []);
});
