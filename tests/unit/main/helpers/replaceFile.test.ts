import assert from "node:assert/strict";
import test from "node:test";
import { replaceFile } from "@main/helpers/replaceFile";

function busyFor(failures: number, platform: NodeJS.Platform, code = "EPERM") {
  const state = { attempts: 0 };
  const deps = { platform, wait: async () => undefined, rename: async () => {
    if (++state.attempts <= failures) throw Object.assign(new Error(code), { code });
  } };
  return { state, deps };
}

test("a file in use on Windows is replaced once it is free", async () => {
  const { state, deps } = busyFor(3, "win32");
  await replaceFile("a", "b", deps);
  assert.equal(state.attempts, 4);
});

test("a file that stays in use, another error and other systems report the failure", async () => {
  await assert.rejects(replaceFile("a", "b", busyFor(Infinity, "win32").deps), /EPERM/);
  const missing = busyFor(1, "win32", "ENOENT");
  await assert.rejects(replaceFile("a", "b", missing.deps), /ENOENT/);
  const linux = busyFor(1, "linux");
  await assert.rejects(replaceFile("a", "b", linux.deps), /EPERM/);
  assert.deepEqual([missing.state.attempts, linux.state.attempts], [1, 1]);
});
