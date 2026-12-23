import assert from "node:assert/strict";
import test from "node:test";
import { resolveBrowserViewport } from "@main/browser/browserViewport";

test("agent pages default to a desktop viewport", () => {
  assert.deepEqual(resolveBrowserViewport(), { width: 1280, height: 800 });
});

test("a requested dimension is kept and the other falls back to the default", () => {
  assert.deepEqual(resolveBrowserViewport({ width: 390 }), { width: 390, height: 800 });
  assert.deepEqual(resolveBrowserViewport({ width: 390, height: 844 }), { width: 390, height: 844 });
});

test("out-of-range dimensions are clamped", () => {
  assert.deepEqual(resolveBrowserViewport({ width: 1, height: 1 }), { width: 320, height: 240 });
  assert.deepEqual(resolveBrowserViewport({ width: 9000, height: 9000 }), { width: 2560, height: 1600 });
});
