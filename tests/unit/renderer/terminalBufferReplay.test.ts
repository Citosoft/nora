import {
  mergeTerminalReplayBuffer,
  shouldApplyTerminalBufferReplay
} from "@/components/app/logic/terminalBufferReplay";
import assert from "node:assert/strict";
import test from "node:test";

test("applies the buffered replay when no live terminal data arrived after the request started", () => {
  assert.equal(shouldApplyTerminalBufferReplay(3, 3), true);
});

test("skips the buffered replay when live terminal data arrived after the request started", () => {
  assert.equal(shouldApplyTerminalBufferReplay(3, 4), false);
});

test("mergeTerminalReplayBuffer returns snapshot directly when no live chunks arrived", () => {
  assert.equal(mergeTerminalReplayBuffer("hello\r\n", []), "hello\r\n");
});

test("mergeTerminalReplayBuffer deduplicates overlapping suffix from in-flight live chunks", () => {
  assert.equal(
    mergeTerminalReplayBuffer("prompt> ls\r\nfile1", ["file1", "\r\nfile2\r\n"]),
    "prompt> ls\r\nfile1\r\nfile2\r\n"
  );
});

test("mergeTerminalReplayBuffer avoids duplicating identical tail already present in snapshot", () => {
  assert.equal(mergeTerminalReplayBuffer("hello world", ["world"]), "hello world");
});

test("mergeTerminalReplayBuffer appends non-overlapping live chunks", () => {
  assert.equal(mergeTerminalReplayBuffer("first\r\n", ["second\r\n"]), "first\r\nsecond\r\n");
});
