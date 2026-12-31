import assert from "node:assert/strict";
import { test } from "node:test";
import { attachWindowStateListeners, getWindowState } from "@main/helpers/windowLifecycle";

test("getWindowState reports restored, maximized, full-screen, and destroyed states with corner mode", () => {
  assert.deepEqual(getWindowState(null, "css", "linux"), {
    isMaximized: false,
    isFullScreen: false,
    platform: "linux",
    cornerMode: "css"
  });

  assert.deepEqual(
    getWindowState(
      { isDestroyed: () => true, isMaximized: () => true, isFullScreen: () => true },
      "native",
      "win32"
    ),
    {
      isMaximized: false,
      isFullScreen: false,
      platform: "win32",
      cornerMode: "native"
    }
  );

  assert.deepEqual(
    getWindowState(
      { isDestroyed: () => false, isMaximized: () => true, isFullScreen: () => false },
      "native",
      "win32"
    ),
    {
      isMaximized: true,
      isFullScreen: false,
      platform: "win32",
      cornerMode: "native"
    }
  );

  assert.deepEqual(
    getWindowState(
      { isDestroyed: () => false, isMaximized: () => false, isFullScreen: () => true },
      "css",
      "linux"
    ),
    {
      isMaximized: false,
      isFullScreen: true,
      platform: "linux",
      cornerMode: "css"
    }
  );
});

test("attachWindowStateListeners subscribes to maximize, unmaximize, full-screen, and restore transitions", () => {
  const registered: string[] = [];
  const handlers = new Map<string, () => void>();
  attachWindowStateListeners(
    {
      on(event, listener) {
        registered.push(event);
        handlers.set(event, listener);
      }
    },
    () => {
      registered.push("notified");
    }
  );

  assert.deepEqual(registered, [
    "maximize",
    "unmaximize",
    "enter-full-screen",
    "leave-full-screen",
    "restore"
  ]);
  handlers.get("restore")?.();
  assert.equal(registered[registered.length - 1], "notified");
});
