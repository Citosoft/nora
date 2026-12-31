import assert from "node:assert/strict";
import { test } from "node:test";
import {
  isLinuxCompositedSession,
  isWindows11OrNewer,
  resolveMainWindowFrameConfig
} from "@main/helpers/windowFrame";

test("isWindows11OrNewer detects Windows 11 Build 22000+ and rejects Windows 10 and invalid strings", () => {
  assert.equal(isWindows11OrNewer("10.0.22000"), true);
  assert.equal(isWindows11OrNewer("10.0.22631"), true);
  assert.equal(isWindows11OrNewer("10.0.26100"), true);
  assert.equal(isWindows11OrNewer("11.0.0"), true);
  assert.equal(isWindows11OrNewer("10.0.19045"), false);
  assert.equal(isWindows11OrNewer("6.3.9600"), false);
  assert.equal(isWindows11OrNewer(""), false);
  assert.equal(isWindows11OrNewer("invalid"), false);
});

test("isLinuxCompositedSession detects Wayland and composited X11 desktops while skipping bare or headless X11", () => {
  assert.equal(isLinuxCompositedSession({ XDG_SESSION_TYPE: "wayland" }), true);
  assert.equal(isLinuxCompositedSession({ WAYLAND_DISPLAY: "wayland-0" }), true);
  assert.equal(isLinuxCompositedSession({ XDG_SESSION_TYPE: "x11", XDG_CURRENT_DESKTOP: "ubuntu:GNOME" }), true);
  assert.equal(isLinuxCompositedSession({ XDG_SESSION_TYPE: "x11", XDG_CURRENT_DESKTOP: "KDE" }), true);
  assert.equal(isLinuxCompositedSession({ XDG_SESSION_TYPE: "x11", DESKTOP_SESSION: "cinnamon" }), true);
  assert.equal(isLinuxCompositedSession({ XDG_SESSION_TYPE: "x11", XDG_CURRENT_DESKTOP: "XFCE" }), true);

  assert.equal(isLinuxCompositedSession({ DISPLAY: ":99" }), false);
  assert.equal(isLinuxCompositedSession({ XDG_SESSION_TYPE: "x11", XDG_CURRENT_DESKTOP: "i3" }), false);
  assert.equal(isLinuxCompositedSession({ XDG_SESSION_TYPE: "x11", DESKTOP_SESSION: "openbox" }), false);
});

test("resolveMainWindowFrameConfig configures native thickFrame rounded corners on Windows 11 and stays square on Windows 10", () => {
  const win11 = resolveMainWindowFrameConfig({
    platform: "win32",
    osRelease: "10.0.22631",
    hardwareAccelerationEnabled: true,
    glassIntensity: 0,
    env: {}
  });
  assert.deepEqual(win11, {
    browserWindowOptions: {
      frame: false,
      thickFrame: true,
      roundedCorners: true
    },
    cornerMode: "native",
    preserveTransparentBacking: false
  });
  assert.equal(win11.browserWindowOptions.transparent, undefined);

  const win10 = resolveMainWindowFrameConfig({
    platform: "win32",
    osRelease: "10.0.19045",
    hardwareAccelerationEnabled: true,
    glassIntensity: 50,
    env: {}
  });
  assert.deepEqual(win10, {
    browserWindowOptions: {
      frame: false,
      thickFrame: true,
      roundedCorners: true
    },
    cornerMode: "none",
    preserveTransparentBacking: false
  });
  assert.equal(win10.browserWindowOptions.transparent, undefined);
});

test("resolveMainWindowFrameConfig uses transparent backing and CSS rounding on composited GPU Linux sessions", () => {
  const wayland = resolveMainWindowFrameConfig({
    platform: "linux",
    osRelease: "6.8.0",
    hardwareAccelerationEnabled: true,
    glassIntensity: 0,
    env: { XDG_SESSION_TYPE: "wayland", WAYLAND_DISPLAY: "wayland-0" }
  });
  assert.deepEqual(wayland, {
    browserWindowOptions: {
      frame: false,
      transparent: true,
      backgroundColor: "#00000000"
    },
    cornerMode: "css",
    preserveTransparentBacking: true
  });

  const gnomeX11 = resolveMainWindowFrameConfig({
    platform: "linux",
    osRelease: "6.8.0",
    hardwareAccelerationEnabled: true,
    glassIntensity: 0,
    env: { XDG_SESSION_TYPE: "x11", XDG_CURRENT_DESKTOP: "ubuntu:GNOME" }
  });
  assert.equal(gnomeX11.cornerMode, "css");
  assert.equal(gnomeX11.preserveTransparentBacking, true);
  assert.equal(gnomeX11.browserWindowOptions.transparent, true);
});

test("resolveMainWindowFrameConfig keeps non-composited or GPU-disabled Linux windows opaque and square", () => {
  const noGpu = resolveMainWindowFrameConfig({
    platform: "linux",
    osRelease: "6.8.0",
    hardwareAccelerationEnabled: false,
    glassIntensity: 50,
    env: { XDG_SESSION_TYPE: "wayland", WAYLAND_DISPLAY: "wayland-0" }
  });
  assert.deepEqual(noGpu, {
    browserWindowOptions: { frame: false },
    cornerMode: "none",
    preserveTransparentBacking: false
  });

  const bareX11Opaque = resolveMainWindowFrameConfig({
    platform: "linux",
    osRelease: "6.8.0",
    hardwareAccelerationEnabled: true,
    glassIntensity: 0,
    env: { DISPLAY: ":0", XDG_CURRENT_DESKTOP: "i3" }
  });
  assert.deepEqual(bareX11Opaque, {
    browserWindowOptions: { frame: false },
    cornerMode: "none",
    preserveTransparentBacking: false
  });

  const bareX11Glass = resolveMainWindowFrameConfig({
    platform: "linux",
    osRelease: "6.8.0",
    hardwareAccelerationEnabled: true,
    glassIntensity: 40,
    env: { DISPLAY: ":0", XDG_CURRENT_DESKTOP: "i3" }
  });
  assert.deepEqual(bareX11Glass, {
    browserWindowOptions: { frame: false },
    cornerMode: "css",
    preserveTransparentBacking: false
  });
});

test("resolveMainWindowFrameConfig keeps native frameless rounding on macOS", () => {
  const mac = resolveMainWindowFrameConfig({
    platform: "darwin",
    osRelease: "24.0.0",
    hardwareAccelerationEnabled: true,
    glassIntensity: 0,
    env: {}
  });
  assert.deepEqual(mac, {
    browserWindowOptions: {
      frame: false,
      roundedCorners: true
    },
    cornerMode: "native",
    preserveTransparentBacking: false
  });
});
