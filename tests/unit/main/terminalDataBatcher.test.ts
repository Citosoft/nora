import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { createTerminalDataBatcher } from "@main/helpers/terminalDataBatcher";

function harness(t: TestContext, options: { maxBufferedChars?: number } = {}) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const sent: Array<[string, string]> = [];
  const batcher = createTerminalDataBatcher({ flush: (sessionId, data) => sent.push([sessionId, data]), intervalMs: 16, ...options });
  t.after(() => batcher.dispose());
  return { batcher, sent, tick: (ms: number) => t.mock.timers.tick(ms) };
}

test("keystroke echo in a quiet session is sent immediately, even while another session is noisy", (t) => {
  const { batcher, sent, tick } = harness(t);
  batcher.push("build", "line 1\n");
  batcher.push("build", "line 2\n");
  batcher.push("shell", "a");
  assert.deepEqual(sent, [["build", "line 1\n"], ["shell", "a"]]);
  tick(16);
  tick(16);
  batcher.push("shell", "b");
  assert.deepEqual(sent.at(-1), ["shell", "b"]);
});

test("sustained output stays coalesced to one batch per interval, in order", (t) => {
  const { batcher, sent, tick } = harness(t);
  batcher.push("s1", "a");
  batcher.push("s1", "b");
  batcher.push("s1", "c");
  assert.deepEqual(sent, [["s1", "a"]]);
  tick(16);
  assert.deepEqual(sent, [["s1", "a"], ["s1", "bc"]]);
  batcher.push("s1", "d");
  assert.equal(sent.length, 2);
  tick(16);
  assert.deepEqual(sent.at(-1), ["s1", "d"]);
});

test("a large first chunk waits for the rest of the redraw", (t) => {
  const { batcher, sent, tick } = harness(t);
  const redraw = "x".repeat(300);
  batcher.push("s1", redraw);
  batcher.push("s1", "end");
  assert.equal(sent.length, 0);
  tick(16);
  assert.deepEqual(sent, [["s1", `${redraw}end`]]);
});

test("a session is flushed as soon as its buffer reaches the threshold", (t) => {
  const { batcher, sent, tick } = harness(t, { maxBufferedChars: 10 });
  batcher.push("s1", "0");
  batcher.push("s1", "12345");
  assert.equal(sent.length, 1);
  batcher.push("s1", "67890");
  assert.deepEqual(sent.at(-1), ["s1", "1234567890"]);
  tick(32);
  assert.equal(sent.length, 2);
});

test("flushAll sends held output and dispose drops it", (t) => {
  const { batcher, sent, tick } = harness(t);
  batcher.push("s1", "a");
  batcher.push("s1", "b");
  batcher.flushAll();
  assert.deepEqual(sent.at(-1), ["s1", "b"]);
  batcher.push("s1", "pending");
  batcher.dispose();
  tick(32);
  assert.equal(sent.length, 2);
});
