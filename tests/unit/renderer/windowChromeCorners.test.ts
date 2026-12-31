import assert from "node:assert/strict";
import { test } from "node:test";
import {
  applyWindowCornerStyle,
  isRestoredRoundedWindow,
  resolveWindowCornerStyle
} from "@/components/app/logic/windowChromeCorners";

test("resolveWindowCornerStyle rounds restored windows where supported and squares maximized or full-screen windows", () => {
  assert.equal(resolveWindowCornerStyle({ cornerMode: "css", isMaximized: false, isFullScreen: false }), "css");
  assert.equal(resolveWindowCornerStyle({ cornerMode: "native", isMaximized: false, isFullScreen: false }), "native");
  assert.equal(resolveWindowCornerStyle({ cornerMode: "none", isMaximized: false, isFullScreen: false }), "square");

  assert.equal(resolveWindowCornerStyle({ cornerMode: "css", isMaximized: true, isFullScreen: false }), "square");
  assert.equal(resolveWindowCornerStyle({ cornerMode: "css", isMaximized: false, isFullScreen: true }), "square");
  assert.equal(resolveWindowCornerStyle({ cornerMode: "native", isMaximized: true, isFullScreen: false }), "square");
  assert.equal(resolveWindowCornerStyle({ cornerMode: "native", isMaximized: false, isFullScreen: true }), "square");
});

test("isRestoredRoundedWindow matches whether title bar controls need rounded-corner clearance", () => {
  assert.equal(isRestoredRoundedWindow({ cornerMode: "native", isMaximized: false, isFullScreen: false }), true);
  assert.equal(isRestoredRoundedWindow({ cornerMode: "css", isMaximized: false, isFullScreen: false }), true);
  assert.equal(isRestoredRoundedWindow({ cornerMode: "none", isMaximized: false, isFullScreen: false }), false);
  assert.equal(isRestoredRoundedWindow({ cornerMode: "css", isMaximized: true, isFullScreen: false }), false);
  assert.equal(isRestoredRoundedWindow({ cornerMode: "native", isMaximized: false, isFullScreen: true }), false);
});

test("applyWindowCornerStyle writes data-window-corners on the root element across transitions", () => {
  const root = { dataset: {} as DOMStringMap } as HTMLElement;

  assert.equal(applyWindowCornerStyle({ cornerMode: "css", isMaximized: false, isFullScreen: false }, root), "css");
  assert.equal(root.dataset.windowCorners, "css");

  assert.equal(applyWindowCornerStyle({ cornerMode: "css", isMaximized: true, isFullScreen: false }, root), "square");
  assert.equal(root.dataset.windowCorners, "square");

  assert.equal(applyWindowCornerStyle({ cornerMode: "css", isMaximized: false, isFullScreen: true }, root), "square");
  assert.equal(root.dataset.windowCorners, "square");

  assert.equal(applyWindowCornerStyle({ cornerMode: "native", isMaximized: false, isFullScreen: false }, root), "native");
  assert.equal(root.dataset.windowCorners, "native");
});
