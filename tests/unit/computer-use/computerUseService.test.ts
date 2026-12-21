import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { createComputerUseAuthPrompts } from "@main/computer-use/authPrompts";
import { createComputerUseAuthStore } from "@main/computer-use/authorizationStore";
import { parseSha256ForAsset, selectChecksumsAsset, selectCuaDriverAsset } from "@main/computer-use/installCuaDriver";
import { resolveCuaDriverBinary } from "@main/computer-use/resolveCuaBinary";
import { createComputerUseService } from "@main/computer-use/service";
import type { ComputerUseDriver } from "@main/types/computer-use/driver.types";
import type { NoraToolContext } from "@main/types/nora-tools/noraTools.types";
import type { ComputerUseSettings } from "@shared/types/computer-use/settings.types";
import type { Conversation } from "@shared/types/conversation/contracts.types";

function makeContext(overrides: { id?: string; audience?: NoraToolContext["audience"]; access?: "read" | "write" } = {}): NoraToolContext {
  const conversation = {
    id: overrides.id ?? "conv-1",
    workspace: { access: overrides.access ?? "write" }
  } as unknown as Conversation;
  return {
    conversation,
    audience: overrides.audience ?? "nora"
  };
}

function makeFakeDriver(): { driver: ComputerUseDriver; clicks: string[] } {
  const clicks: string[] = [];
  const driver: ComputerUseDriver = {
    resolvedBinaryPath: () => "/usr/local/bin/cua-driver",
    isAvailable: () => true,
    checkPermissions: async () => ({ accessibility: "granted", screenRecording: "granted" }),
    listWindows: async () => [
      { id: "win-1", appName: "Safari", title: "Docs", pid: 42 },
      { id: "win-2", appName: "Notes", title: "Scratchpad", pid: 99 }
    ],
    getWindowState: async (windowId) => ({
      window: { id: windowId, appName: "Safari", title: "Docs" },
      tree: "AXWindow \"Docs\""
    }),
    click: async (input) => {
      clicks.push(input.windowId);
      return `clicked ${input.windowId}`;
    },
    typeText: async (input) => `typed ${input.text}`,
    pressKey: async (input) => `pressed ${input.key}`,
    scroll: async (input) => `scrolled ${input.deltaY}`,
    close: async () => undefined
  };
  return { driver, clicks };
}

test("ComputerUseService enforces opt-in settings and audience policy", async () => {
  let settings: ComputerUseSettings = { enabled: false, allowBots: false, driverPath: null };
  const { driver } = makeFakeDriver();
  const service = createComputerUseService({
    getSettings: () => settings,
    driver,
    authStore: createComputerUseAuthStore(),
    prompts: createComputerUseAuthPrompts({ nextId: () => "p-1", now: () => "2026-12-04T00:00:00Z", timeoutMs: 5000, onChanged: () => undefined }),
    conversationIdsFor: (ctx) => [ctx.conversation.id]
  });

  await assert.rejects(() => service.listWindows(makeContext()), /turned off/i);

  settings = { enabled: true, allowBots: false, driverPath: null };
  const windows = await service.listWindows(makeContext({ audience: "nora" }));
  assert.equal(windows.length, 2);

  await assert.rejects(() => service.listWindows(makeContext({ audience: "bot" })), /disabled for bots/i);
  await assert.rejects(() => service.listWindows(makeContext({ audience: "worker" })), /Worker threads cannot/i);
  await assert.rejects(() => service.listWindows(makeContext({ audience: "nora", access: "read" })), /Read-only/i);

  settings = { enabled: true, allowBots: true, driverPath: null };
  const botWindows = await service.listWindows(makeContext({ audience: "bot" }));
  assert.equal(botWindows.length, 2);
});

test("ComputerUseService requires per-window authorization and respects thread vs session scope", async () => {
  let promptSeq = 0;
  const { driver, clicks } = makeFakeDriver();
  const prompts = createComputerUseAuthPrompts({
    nextId: () => `prompt-${++promptSeq}`,
    now: () => "2026-12-04T00:00:00Z",
    timeoutMs: 5000,
    onChanged: () => undefined
  });
  const service = createComputerUseService({
    getSettings: () => ({ enabled: true, allowBots: false, driverPath: null }),
    driver,
    authStore: createComputerUseAuthStore({ now: () => "2026-12-04T00:00:00Z" }),
    prompts,
    conversationIdsFor: (ctx) => [ctx.conversation.id]
  });

  const controller = new AbortController();
  const clickPromise = service.click({ windowId: "win-1", elementToken: "e1" }, makeContext({ id: "conv-a" }), controller.signal);

  // Wait a microtask for listWindows() to resolve and prompt to open.
  await new Promise((resolve) => setTimeout(resolve, 10));
  const pending = service.pendingPrompts();
  assert.equal(pending.length, 1);
  assert.equal(pending[0]?.appName, "Safari");

  await service.answerPrompt({ kind: "allow-thread", promptId: pending[0]!.id });
  assert.equal(await clickPromise, "clicked win-1");
  assert.deepEqual(clicks, ["win-1"]);

  // Same thread reuses grant without prompting again.
  assert.equal(await service.click({ windowId: "win-1" }, makeContext({ id: "conv-a" }), controller.signal), "clicked win-1");
  assert.equal(service.pendingPrompts().length, 0);

  // Different thread must prompt again when previous grant was thread-scoped; declining rejects.
  const otherThreadClick = service.click({ windowId: "win-1" }, makeContext({ id: "conv-b" }), controller.signal);
  await new Promise((resolve) => setTimeout(resolve, 10));
  const secondPrompt = service.pendingPrompts()[0];
  assert.ok(secondPrompt);
  await service.answerPrompt({ kind: "decline", promptId: secondPrompt.id });
  await assert.rejects(() => otherThreadClick, /declined/i);

  // Revoking removes existing grants.
  const statusAfterRevoke = await service.revokeWindow("win-1");
  assert.equal(statusAfterRevoke.authorizedWindows.length, 0);
});

test("resolveCuaDriverBinary prefers configured path, then bundled resources, then PATH", () => {
  const bundledPath = path.join("/app/resources", "cua-driver", "cua-driver");
  const envBinPath = path.join("/custom-bin", "cua-driver");
  const existing = new Set(["/custom/cua-driver", bundledPath, envBinPath]);
  const existsSync = (candidate: string) => existing.has(candidate);

  assert.equal(
    resolveCuaDriverBinary({ configuredPath: "/custom/cua-driver", resourcesPath: "/app/resources", envPath: "/custom-bin", platform: "darwin", existsSync }),
    "/custom/cua-driver"
  );
  assert.equal(
    resolveCuaDriverBinary({ configuredPath: null, resourcesPath: "/app/resources", envPath: "/custom-bin", platform: "darwin", existsSync }),
    bundledPath
  );
  assert.equal(
    resolveCuaDriverBinary({ configuredPath: null, resourcesPath: "/missing", envPath: "/custom-bin", platform: "darwin", existsSync }),
    envBinPath
  );
  assert.equal(
    resolveCuaDriverBinary({ configuredPath: null, resourcesPath: "/missing", managedInstallDir: null, envPath: "/nowhere", platform: "darwin", existsSync }),
    null
  );
});

test("selectCuaDriverAsset picks the right prebuilt binary for macOS, Windows, and Linux", () => {
  const assets = [
    { name: "SHA256SUMS", browser_download_url: "https://example.test/SHA256SUMS" },
    { name: "cua-driver-aarch64-apple-darwin.tar.gz.sha256", browser_download_url: "https://example.test/mac.sha256" },
    { name: "cua-driver-aarch64-apple-darwin.tar.gz", browser_download_url: "https://example.test/mac-arm64.tar.gz" },
    { name: "cua-driver-x86_64-apple-darwin.tar.gz", browser_download_url: "https://example.test/mac-x64.tar.gz" },
    { name: "cua-driver-x86_64-pc-windows-msvc.zip", browser_download_url: "https://example.test/win-x64.zip" },
    { name: "cua-driver-aarch64-pc-windows-msvc.zip", browser_download_url: "https://example.test/win-arm64.zip" },
    { name: "cua-driver-x86_64-unknown-linux-gnu.tar.gz", browser_download_url: "https://example.test/linux-x64.tar.gz" },
    { name: "cua-driver-aarch64-unknown-linux-gnu.tar.gz", browser_download_url: "https://example.test/linux-arm64.tar.gz" }
  ];

  assert.equal(selectCuaDriverAsset(assets, "darwin", "arm64")?.name, "cua-driver-aarch64-apple-darwin.tar.gz");
  assert.equal(selectCuaDriverAsset(assets, "darwin", "x64")?.name, "cua-driver-x86_64-apple-darwin.tar.gz");
  assert.equal(selectCuaDriverAsset(assets, "win32", "x64")?.name, "cua-driver-x86_64-pc-windows-msvc.zip");
  assert.equal(selectCuaDriverAsset(assets, "win32", "arm64")?.name, "cua-driver-aarch64-pc-windows-msvc.zip");
  assert.equal(selectCuaDriverAsset(assets, "linux", "x64")?.name, "cua-driver-x86_64-unknown-linux-gnu.tar.gz");
  assert.equal(selectCuaDriverAsset(assets, "linux", "arm64")?.name, "cua-driver-aarch64-unknown-linux-gnu.tar.gz");
});

test("selectCuaDriverAsset prefers cua-driver-rs CLI archives and ignores npm tarballs and skills bundles", () => {
  const assets = [
    { name: "checksums.txt", browser_download_url: "https://example.test/checksums.txt" },
    { name: "SHA256SUMS.sigstore.json", browser_download_url: "https://example.test/SHA256SUMS.sigstore.json" },
    { name: "SHA256SUMS", browser_download_url: "https://example.test/SHA256SUMS" },
    { name: "trycua-cua-driver-darwin-arm64-0.82.1.tgz", browser_download_url: "https://example.test/npm-mac-arm64.tgz" },
    { name: "trycua-cua-driver-darwin-x64-0.82.1.tgz", browser_download_url: "https://example.test/npm-mac-x64.tgz" },
    { name: "trycua-cua-driver-linux-x64-gnu-0.82.1.tgz", browser_download_url: "https://example.test/npm-linux-x64.tgz" },
    { name: "trycua-cua-driver-linux-arm64-gnu-0.82.1.tgz", browser_download_url: "https://example.test/npm-linux-arm64.tgz" },
    { name: "trycua-cua-driver-win32-x64-msvc-0.82.1.tgz", browser_download_url: "https://example.test/npm-win-x64.tgz" },
    { name: "trycua-cua-driver-win32-arm64-msvc-0.82.1.tgz", browser_download_url: "https://example.test/npm-win-arm64.tgz" },
    { name: "cua-driver-rs-v0.82.1-skills.tar.gz", browser_download_url: "https://example.test/skills.tar.gz" },
    { name: "cua-driver-rs-0.82.1-darwin-arm64.tar.gz", browser_download_url: "https://example.test/mac-arm64-full.tar.gz" },
    { name: "cua-driver-rs-0.82.1-darwin-arm64-binary.tar.gz", browser_download_url: "https://example.test/mac-arm64-binary.tar.gz" },
    { name: "cua-driver-rs-0.82.1-darwin-arm64-cli.tar.gz", browser_download_url: "https://example.test/mac-arm64-cli.tar.gz" },
    { name: "cua-driver-rs-0.82.1-darwin-x86_64-binary.tar.gz", browser_download_url: "https://example.test/mac-x64-binary.tar.gz" },
    { name: "cua-driver-rs-0.82.1-darwin-x86_64-cli.tar.gz", browser_download_url: "https://example.test/mac-x64-cli.tar.gz" },
    { name: "cua-driver-rs-0.82.1-linux-x86_64-binary.tar.gz", browser_download_url: "https://example.test/linux-x64-binary.tar.gz" },
    { name: "cua-driver-rs-0.82.1-linux-x86_64-cli.tar.gz", browser_download_url: "https://example.test/linux-x64-cli.tar.gz" },
    { name: "cua-driver-rs-0.82.1-linux-arm64-binary.tar.gz", browser_download_url: "https://example.test/linux-arm64-binary.tar.gz" },
    { name: "cua-driver-rs-0.82.1-linux-arm64-cli.tar.gz", browser_download_url: "https://example.test/linux-arm64-cli.tar.gz" },
    { name: "cua-driver-rs-0.82.1-windows-x86_64.zip", browser_download_url: "https://example.test/win-x64-full.zip" },
    { name: "cua-driver-rs-0.82.1-windows-x86_64-binary.zip", browser_download_url: "https://example.test/win-x64-binary.zip" },
    { name: "cua-driver-rs-0.82.1-windows-x86_64-cli.zip", browser_download_url: "https://example.test/win-x64-cli.zip" },
    { name: "cua-driver-rs-0.82.1-windows-arm64-binary.zip", browser_download_url: "https://example.test/win-arm64-binary.zip" },
    { name: "cua-driver-rs-0.82.1-windows-arm64-cli.zip", browser_download_url: "https://example.test/win-arm64-cli.zip" }
  ];

  assert.equal(selectCuaDriverAsset(assets, "darwin", "arm64")?.name, "cua-driver-rs-0.82.1-darwin-arm64-cli.tar.gz");
  assert.equal(selectCuaDriverAsset(assets, "darwin", "x64")?.name, "cua-driver-rs-0.82.1-darwin-x86_64-cli.tar.gz");
  assert.equal(selectCuaDriverAsset(assets, "linux", "x64")?.name, "cua-driver-rs-0.82.1-linux-x86_64-cli.tar.gz");
  assert.equal(selectCuaDriverAsset(assets, "linux", "arm64")?.name, "cua-driver-rs-0.82.1-linux-arm64-cli.tar.gz");
  assert.equal(selectCuaDriverAsset(assets, "win32", "x64")?.name, "cua-driver-rs-0.82.1-windows-x86_64-cli.zip");
  assert.equal(selectCuaDriverAsset(assets, "win32", "arm64")?.name, "cua-driver-rs-0.82.1-windows-arm64-cli.zip");

  // When -cli is absent (older releases), falls back to -binary over full archive and still ignores npm tarballs.
  const withoutCli = assets.filter((asset) => !asset.name.includes("-cli."));
  assert.equal(selectCuaDriverAsset(withoutCli, "win32", "x64")?.name, "cua-driver-rs-0.82.1-windows-x86_64-binary.zip");
  assert.equal(selectCuaDriverAsset(withoutCli, "linux", "x64")?.name, "cua-driver-rs-0.82.1-linux-x86_64-binary.tar.gz");

  assert.equal(selectChecksumsAsset(assets, "cua-driver-rs-0.82.1-linux-x86_64-cli.tar.gz")?.name, "SHA256SUMS");
});

test("parseSha256ForAsset matches filenames in SHA256SUMS", () => {
  const digest = "a".repeat(64);
  const checksums = `${digest}  cua-driver-aarch64-apple-darwin.tar.gz\n${"b".repeat(64)} *dist/cua-driver-x86_64-pc-windows-msvc.zip\n`;
  assert.equal(parseSha256ForAsset(checksums, "cua-driver-aarch64-apple-darwin.tar.gz"), digest);
  assert.equal(parseSha256ForAsset(checksums, "cua-driver-x86_64-pc-windows-msvc.zip"), "b".repeat(64));
  assert.equal(parseSha256ForAsset(checksums, "missing.tar.gz"), null);
});

test("ComputerUseService.installDriver emits progress phases and surfaces errors cleanly", async () => {
  const { driver } = makeFakeDriver();
  const seenPhases: string[] = [];
  const service = createComputerUseService({
    getSettings: () => ({ enabled: true, allowBots: false, driverPath: null }),
    driver,
    authStore: createComputerUseAuthStore(),
    prompts: createComputerUseAuthPrompts({ nextId: () => "p-1", now: () => "2026-12-04T00:00:00Z", timeoutMs: 5000, onChanged: () => undefined }),
    conversationIdsFor: (ctx) => [ctx.conversation.id],
    installDriver: async (onProgress) => {
      onProgress({ phase: "checking", message: "Checking…" });
      onProgress({ phase: "downloading", message: "Downloading…", percent: 50 });
      onProgress({ phase: "complete", message: "Installed", percent: 100, version: "v0.47.0" });
      return { binaryPath: "/Users/test/.nora/tools/cua-driver/cua-driver", version: "v0.47.0" };
    },
    onStatusChanged: (status) => { seenPhases.push(status.installProgress.phase); }
  });

  const finalStatus = await service.installDriver();
  assert.equal(finalStatus.installProgress.phase, "complete");
  assert.equal(finalStatus.installProgress.percent, 100);
  assert.ok(seenPhases.includes("checking"));
  assert.ok(seenPhases.includes("downloading"));
  assert.ok(seenPhases.includes("complete"));
});
