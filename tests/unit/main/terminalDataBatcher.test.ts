import assert from "node:assert/strict";
import test from "node:test";
import { createTerminalDataBatcher } from "@main/helpers/terminalDataBatcher";

test("terminal data batcher coalesces rapid chunks per session and flushes in order", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const sent: Array<[string, string]> = [];
  const batcher = createTerminalDataBatcher({
    flush: (sessionId, data) => sent.push([sessionId, data]),
    intervalMs: 16
  });

  batcher.push("s1", "hello ");
  batcher.push("s2", "build ");
  batcher.push("s1", "world\n");
  batcher.push("s2", "done\n");
  assert.equal(sent.length, 0);

  t.mock.timers.tick(16);
  assert.deepEqual(sent, [
    ["s1", "hello world\n"],
    ["s2", "build done\n"]
  ]);
  batcher.dispose();
});

test("terminal data batcher flushes a session immediately when its buffer reaches the byte threshold", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const sent: Array<[string, string]> = [];
  const batcher = createTerminalDataBatcher({
    flush: (sessionId, data) => sent.push([sessionId, data]),
    intervalMs: 16,
    maxBufferedChars: 10
  });

  batcher.push("s1", "12345");
  assert.equal(sent.length, 0);
  batcher.push("s1", "67890");
  assert.deepEqual(sent, [["s1", "1234567890"]]);

  t.mock.timers.tick(16);
  assert.equal(sent.length, 1);
  batcher.dispose();
});

test("terminal data batcher drops pending chunks on dispose", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const sent: Array<[string, string]> = [];
  const batcher = createTerminalDataBatcher({
    flush: (sessionId, data) => sent.push([sessionId, data]),
    intervalMs: 16
  });

  batcher.push("s1", "pending");
  batcher.dispose();
  t.mock.timers.tick(32);
  assert.equal(sent.length, 0);
});
