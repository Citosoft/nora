import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { createDraftBuffer } from "@/components/app/logic/draftBuffer";
import { registerPendingFileDraft, clearPendingFileDraft, settleFileDraft } from "@/components/app/logic/pendingFileDrafts";
import type { FileEditorTab } from "@/components/app/types";

function harness(context: TestContext) {
  context.mock.timers.enable({ apis: ["setTimeout"] });
  const editor = { text: "", reads: 0 };
  const published: string[] = [];
  const buffer = createDraftBuffer({
    value: "",
    read: () => { editor.reads += 1; return editor.text; },
    publish: (text) => published.push(text),
    replace: (text) => { editor.text = text; }
  });
  const type = (text: string): void => { editor.text = text; buffer.changed(); };
  return { editor, published, buffer, type, tick: (ms: number) => context.mock.timers.tick(ms) };
}

test("the text is read and published once, when typing pauses", (context) => {
  const { editor, published, type, tick } = harness(context);
  for (const text of ["a", "ab", "abc"]) { type(text); tick(50); }
  assert.equal(editor.reads, 0);
  tick(200);
  assert.deepEqual(published, ["abc"]);
  assert.equal(editor.reads, 1);
});

test("a late acknowledgement of an older publish does not undo newer typing", (context) => {
  const { editor, published, buffer, type } = harness(context);
  type("one");
  buffer.flush();
  type("one two");
  buffer.flush();
  type("one two three");
  buffer.receive("one");
  buffer.receive("one two");
  assert.equal(editor.text, "one two three");
  buffer.flush();
  assert.deepEqual(published, ["one", "one two", "one two three"]);
});

test("an external replacement wins over pending typing", (context) => {
  const { editor, published, buffer, type, tick } = harness(context);
  type("draft");
  buffer.receive("reverted");
  assert.equal(editor.text, "reverted");
  tick(1000);
  assert.deepEqual(published, []);
});

test("settling a tab returns the text still held by its editor", () => {
  const tab: FileEditorTab = { projectId: "p", path: "a.ts", rootPath: null, kind: "text", content: "old", savedContent: "old",
    imageDataUrl: null, imageMimeType: null, isLoading: false, isSaving: false, errorMessage: null };
  registerPendingFileDraft(tab, () => "typed");
  assert.equal(settleFileDraft(tab).content, "typed");
  assert.equal(settleFileDraft({ ...tab, projectId: "other" }).content, "old");
  clearPendingFileDraft(tab);
  assert.equal(settleFileDraft(tab), tab);
});
