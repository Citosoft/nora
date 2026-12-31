import assert from "node:assert/strict";
import { test } from "node:test";
import {
  applyWindowPlatform,
  detectRendererPlatform,
  normalizeRendererPlatform,
  usesSubtleDesktopScrollbars
} from "@/components/app/logic/windowPlatform";

test("normalizeRendererPlatform maps OS and navigator platform strings cleanly", () => {
  assert.equal(normalizeRendererPlatform("darwin"), "darwin");
  assert.equal(normalizeRendererPlatform("MacIntel"), "darwin");
  assert.equal(normalizeRendererPlatform("macOS"), "darwin");

  assert.equal(normalizeRendererPlatform("win32"), "win32");
  assert.equal(normalizeRendererPlatform("Win32"), "win32");
  assert.equal(normalizeRendererPlatform("Windows"), "win32");

  assert.equal(normalizeRendererPlatform("linux"), "linux");
  assert.equal(normalizeRendererPlatform("Linux x86_64"), "linux");
  assert.equal(normalizeRendererPlatform("freebsd"), "linux");
  assert.equal(normalizeRendererPlatform(undefined), "linux");
});

test("detectRendererPlatform prefers userAgentData.platform and falls back to navigator.platform", () => {
  assert.equal(detectRendererPlatform({ userAgentData: { platform: "Windows" }, platform: "Linux x86_64" }), "win32");
  assert.equal(detectRendererPlatform({ userAgentData: { platform: "macOS" }, platform: "Win32" }), "darwin");
  assert.equal(detectRendererPlatform({ platform: "Linux aarch64" }), "linux");
  assert.equal(detectRendererPlatform(null), "linux");
});

test("usesSubtleDesktopScrollbars enables subtle scrollbars on Windows and Linux only", () => {
  assert.equal(usesSubtleDesktopScrollbars("win32"), true);
  assert.equal(usesSubtleDesktopScrollbars("linux"), true);
  assert.equal(usesSubtleDesktopScrollbars("darwin"), false);
  assert.equal(usesSubtleDesktopScrollbars("MacIntel"), false);
});

test("applyWindowPlatform writes normalized data-platform on the root element", () => {
  const root = { dataset: {} as DOMStringMap } as HTMLElement;

  assert.equal(applyWindowPlatform("win32", root), "win32");
  assert.equal(root.dataset.platform, "win32");

  assert.equal(applyWindowPlatform("linux", root), "linux");
  assert.equal(root.dataset.platform, "linux");

  assert.equal(applyWindowPlatform("darwin", root), "darwin");
  assert.equal(root.dataset.platform, "darwin");
});
