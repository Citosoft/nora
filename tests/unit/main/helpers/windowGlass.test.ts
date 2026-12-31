import assert from "node:assert/strict";
import { test } from "node:test";
import { createWindowGlassController, getInitialWindowGlassOptions } from "@main/helpers/windowGlass";
import type { GlassTargetWindow } from "@main/types/windowGlass.types";

function createFakeWindow(options?: { destroyed?: boolean; throwOnMaterial?: boolean }) {
  const calls: string[] = [];
  const window: GlassTargetWindow = {
    isDestroyed: () => options?.destroyed === true,
    setBackgroundColor: (color) => { calls.push(`bg:${color}`); },
    setVibrancy: (type) => { calls.push(`vibrancy:${type ?? "null"}`); },
    setBackgroundMaterial: (material) => {
      if (options?.throwOnMaterial) throw new Error("unsupported");
      calls.push(`material:${material}`);
    }
  };
  return { window, calls };
}

test("getInitialWindowGlassOptions configures native transparency per platform only when glass and GPU are enabled", () => {
  assert.deepEqual(
    getInitialWindowGlassOptions({ glassIntensity: 0, hardwareAccelerationEnabled: true, platform: "darwin" }),
    { backgroundColor: "#0b0d12" }
  );
  assert.deepEqual(
    getInitialWindowGlassOptions({ glassIntensity: 50, hardwareAccelerationEnabled: false, platform: "darwin" }),
    { backgroundColor: "#0b0d12" }
  );
  assert.deepEqual(
    getInitialWindowGlassOptions({ glassIntensity: 50, hardwareAccelerationEnabled: true, platform: "darwin" }),
    { backgroundColor: "#00000000", vibrancy: "under-window", visualEffectState: "active" }
  );
  assert.deepEqual(
    getInitialWindowGlassOptions({ glassIntensity: 50, hardwareAccelerationEnabled: true, platform: "win32" }),
    { backgroundColor: "#00000000", backgroundMaterial: "acrylic" }
  );
  assert.deepEqual(
    getInitialWindowGlassOptions({ glassIntensity: 50, hardwareAccelerationEnabled: true, platform: "linux" }),
    { backgroundColor: "#00000000", transparent: true }
  );
  assert.deepEqual(
    getInitialWindowGlassOptions({ glassIntensity: 0, hardwareAccelerationEnabled: true, platform: "linux" }),
    { backgroundColor: "#0b0d12" }
  );
});

test("createWindowGlassController toggles macOS vibrancy once across slider drags and syncs themeSource", () => {
  const themeSources: string[] = [];
  const controller = createWindowGlassController({
    platform: "darwin",
    setThemeSource: (source) => { themeSources.push(source); }
  });
  const { window, calls } = createFakeWindow();
  controller.registerWindow(window, { initiallyTransparent: false });

  assert.deepEqual(
    controller.applyAppearance(window, {
      glassIntensity: 20,
      themeMode: "dark",
      resolvedTheme: "dark",
      hardwareAccelerationEnabled: true
    }),
    { requiresRestart: false }
  );
  assert.deepEqual(
    controller.applyAppearance(window, {
      glassIntensity: 75,
      themeMode: "dark",
      resolvedTheme: "dark",
      hardwareAccelerationEnabled: true
    }),
    { requiresRestart: false }
  );
  assert.deepEqual(calls, ["bg:#00000000", "vibrancy:under-window"]);

  assert.deepEqual(
    controller.applyAppearance(window, {
      glassIntensity: 0,
      themeMode: "light",
      resolvedTheme: "light",
      hardwareAccelerationEnabled: true
    }),
    { requiresRestart: false }
  );
  assert.deepEqual(calls, ["bg:#00000000", "vibrancy:under-window", "vibrancy:null", "bg:#ffffff"]);
  assert.deepEqual(themeSources, ["dark", "dark", "light"]);
});

test("createWindowGlassController flags Linux relaunch only when crossing the startup transparent state", () => {
  const controller = createWindowGlassController({
    platform: "linux",
    setThemeSource: () => undefined
  });

  // Started opaque at 0%: enabling glass needs a restart, sliding back to 0% clears the requirement.
  const opaqueStart = createFakeWindow();
  controller.registerWindow(opaqueStart.window, { initiallyTransparent: false });
  assert.deepEqual(
    controller.applyAppearance(opaqueStart.window, {
      glassIntensity: 40,
      themeMode: "dark",
      resolvedTheme: "dark",
      hardwareAccelerationEnabled: true
    }),
    { requiresRestart: true }
  );
  assert.deepEqual(
    controller.applyAppearance(opaqueStart.window, {
      glassIntensity: 0,
      themeMode: "dark",
      resolvedTheme: "dark",
      hardwareAccelerationEnabled: true
    }),
    { requiresRestart: false }
  );

  // Started transparent at >0% without preserved backing: adjusting intensity stays live; sliding to 0% restores opaque fill and asks to restart.
  const transparentStart = createFakeWindow();
  controller.registerWindow(transparentStart.window, { initiallyTransparent: true });
  assert.deepEqual(
    controller.applyAppearance(transparentStart.window, {
      glassIntensity: 80,
      themeMode: "dark",
      resolvedTheme: "dark",
      hardwareAccelerationEnabled: true
    }),
    { requiresRestart: false }
  );
  assert.deepEqual(
    controller.applyAppearance(transparentStart.window, {
      glassIntensity: 0,
      themeMode: "light",
      resolvedTheme: "light",
      hardwareAccelerationEnabled: true
    }),
    { requiresRestart: true }
  );
  assert.deepEqual(transparentStart.calls, ["bg:#00000000", "bg:#ffffff"]);

  // Composited Linux window preserving transparent backing for rounded corners keeps #00000000 at 0% glass with no restart required.
  const roundedLinux = createFakeWindow();
  controller.registerWindow(roundedLinux.window, { initiallyTransparent: true, preserveTransparentBacking: true });
  assert.deepEqual(
    controller.applyAppearance(roundedLinux.window, {
      glassIntensity: 0,
      themeMode: "light",
      resolvedTheme: "light",
      hardwareAccelerationEnabled: true
    }),
    { requiresRestart: false }
  );
  assert.deepEqual(
    controller.applyAppearance(roundedLinux.window, {
      glassIntensity: 60,
      themeMode: "dark",
      resolvedTheme: "dark",
      hardwareAccelerationEnabled: true
    }),
    { requiresRestart: false }
  );
  assert.deepEqual(roundedLinux.calls, ["bg:#00000000", "bg:#00000000"]);
});

test("createWindowGlassController ignores destroyed windows and swallows unsupported Windows material errors", () => {
  const controller = createWindowGlassController({
    platform: "win32",
    setThemeSource: () => undefined
  });

  const destroyed = createFakeWindow({ destroyed: true });
  assert.deepEqual(
    controller.applyAppearance(destroyed.window, {
      glassIntensity: 60,
      themeMode: "system",
      resolvedTheme: "dark",
      hardwareAccelerationEnabled: true
    }),
    { requiresRestart: false }
  );
  assert.deepEqual(destroyed.calls, []);

  const legacyWin = createFakeWindow({ throwOnMaterial: true });
  controller.registerWindow(legacyWin.window, { initiallyTransparent: false });
  assert.deepEqual(
    controller.applyAppearance(legacyWin.window, {
      glassIntensity: 60,
      themeMode: "system",
      resolvedTheme: "dark",
      hardwareAccelerationEnabled: true
    }),
    { requiresRestart: false }
  );
  assert.deepEqual(legacyWin.calls, ["bg:#00000000"]);
});
