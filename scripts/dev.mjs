import { writeAnalyticsBuildConfig } from "./analytics-build-config.mjs";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { access, cp, mkdir, rm } from "node:fs/promises";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { context } from "esbuild";
import { prepareMacDevApp } from "./devMacApp.mjs";
import { writeAccountBuildConfig } from "./account-build-config.mjs";
import { resolveLatestChangelog } from "./release-notes-asset.mjs";

const root = process.cwd();
const isWindows = process.platform === "win32";
const isMac = process.platform === "darwin";
const require = createRequire(import.meta.url);
const nodeExe = process.execPath;
const tscCli = path.join(root, "node_modules", "typescript", "bin", "tsc");
const tscAliasCli = path.join(root, "node_modules", "tsc-alias", "dist", "bin", "index.js");
const tailwindCli = path.join(root, "node_modules", "tailwindcss", "lib", "cli.js");
const generateOAuthBuildConfigScript = path.join(root, "scripts", "generate-oauth-build-config.mjs");
const rendererDir = path.join(root, "renderer");
const rendererIconSvgPath = path.join(root, "renderer", "icon.svg");
const rendererIconPngPath = path.join(root, "renderer", "icon.png");
const rendererIcon256Path = path.join(root, "renderer", "icon-256.png");
const rendererIconIcoPath = path.join(root, "renderer", "icon.ico");
const rendererIconIcnsPath = path.join(root, "renderer", "icon.icns");
const distMainPath = path.join(root, "dist", "main", "main.js");
const distPreloadPath = path.join(root, "dist", "main", "preload.js");
const distRendererBundlePath = path.join(root, "dist", "renderer", "bundle.js");
const distRendererCssPath = path.join(root, "dist", "renderer", "styles.css");
const distRendererIndexPath = path.join(root, "dist", "renderer", "index.html");
const disableGpu = process.argv.includes("--disable-gpu");
const freshStart = process.argv.includes("--fresh");
const forwardedElectronArgs = process.argv.slice(2).filter((arg) => arg !== "--disable-gpu" && arg !== "--fresh");

function resolveDevProfilePaths() {
  const home = os.homedir();
  const appData = isMac
    ? path.join(home, "Library", "Application Support")
    : isWindows
      ? (process.env.APPDATA || path.join(home, "AppData", "Roaming"))
      : (process.env.XDG_CONFIG_HOME || path.join(home, ".config"));
  return {
    noraRoot: path.join(home, ".nora-dev"),
    userDataDirectory: path.join(appData, "Nora Development")
  };
}

async function clearDevProfile() {
  const { noraRoot, userDataDirectory } = resolveDevProfilePaths();
  await rm(noraRoot, { recursive: true, force: true });
  await rm(userDataDirectory, { recursive: true, force: true });
  console.log(`[dev] Cleared dev profile (${noraRoot}, ${userDataDirectory})`);
}

let electronProcess = null;
let electronLifecycle = Promise.resolve();
let macDevApp = null;
let restartTimer = null;
let startTimer = null;
let staticCopyPromise = Promise.resolve();

async function resolveElectronExecutable() {
  try {
    const electronPath = require("electron");
    await access(electronPath);
    return electronPath;
  } catch (_error) {
    const fallbackPath = isWindows
      ? path.join(root, "node_modules", "electron", "dist", "electron.exe")
      : isMac
        ? path.join(root, "node_modules", "electron", "dist", "Electron.app", "Contents", "MacOS", "Electron")
        : path.join(root, "node_modules", "electron", "dist", "electron");

    await access(fallbackPath);
    return fallbackPath;
  }
}

function spawnLongRunning(command, args, label, extraEnv = {}) {
  const child = spawn(command, args, {
    cwd: root,
    env: {
      ...process.env,
      ...extraEnv
    },
    stdio: "inherit",
    shell: false
  });

  child.on("exit", (code, signal) => {
    if (signal === "SIGTERM") {
      return;
    }
    console.error(`[${label}] exited with code ${code ?? "unknown"}`);
  });

  return child;
}

function runCommand(command, args, label, extraEnv = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: root,
      env: {
        ...process.env,
        ...extraEnv
      },
      stdio: "inherit",
      shell: false
    });

    child.on("exit", (code, signal) => {
      if (signal) {
        reject(new Error(`[${label}] terminated with signal ${signal}`));
        return;
      }
      if (code !== 0) {
        reject(new Error(`[${label}] exited with code ${code ?? "unknown"}`));
        return;
      }
      resolve();
    });

    child.on("error", reject);
  });
}

async function copyStatic() {
  await writeAccountBuildConfig();
  await writeAnalyticsBuildConfig();
  await mkdir(path.join(root, "dist", "renderer"), { recursive: true });
  await mkdir(path.join(root, "dist", "runtime"), { recursive: true });
  await cp(path.join(root, "skills"), path.join(root, "dist", "skills"), { recursive: true });
  await runCommand(nodeExe, [generateOAuthBuildConfigScript], "oauth-build-config");
  await cp(path.join(root, "renderer", "index.html"), path.join(root, "dist", "renderer", "index.html"));
  await cp(path.join(root, "renderer", "island.html"), path.join(root, "dist", "renderer", "island.html"));
  await cp(rendererIconSvgPath, path.join(root, "dist", "renderer", "icon.svg"));
  await cp(rendererIconPngPath, path.join(root, "dist", "renderer", "icon.png"));
  await cp(rendererIcon256Path, path.join(root, "dist", "renderer", "icon-256.png"));
  await cp(rendererIconIcoPath, path.join(root, "dist", "renderer", "icon.ico"));
  await cp(rendererIconIcnsPath, path.join(root, "dist", "renderer", "icon.icns"));
  // App icons the import flow shows; unlike product-icons they have no online fallback.
  await cp(path.join(root, "renderer", "brand-icons"), path.join(root, "dist", "renderer", "brand-icons"), { recursive: true });
}

function scheduleStaticCopy() {
  staticCopyPromise = staticCopyPromise
    .then(() => copyStatic())
    .catch((error) => {
      console.error(error);
    });
}

function watchPolledFile(filePath, onChange, interval = 250) {
  let initialized = false;

  const listener = (current, previous) => {
    if (!initialized) {
      initialized = true;
      return;
    }
    if (current.mtimeMs === previous.mtimeMs && current.size === previous.size) {
      return;
    }
    onChange();
  };

  fs.watchFile(filePath, { interval }, listener);
  return () => {
    fs.unwatchFile(filePath, listener);
  };
}

function watchStatic() {
  scheduleStaticCopy();

  const staticFiles = [
    "index.html",
    "island.html",
    "icon.svg"
  ];
  const cleanupFns = staticFiles.map((filename) =>
    watchPolledFile(path.join(rendererDir, filename), () => {
      scheduleStaticCopy();
    })
  );

  return () => {
    for (const cleanup of cleanupFns) {
      cleanup();
    }
  };
}

function watchEnvFile() {
  const envPath = path.join(root, ".env");
  if (!fs.existsSync(envPath)) {
    return () => {};
  }

  return watchPolledFile(envPath, () => {
    void runCommand(nodeExe, [generateOAuthBuildConfigScript], "oauth-build-config")
      .then(() => {
        scheduleElectronRestart();
      })
      .catch((error) => {
        console.error(error);
      });
  });
}

async function watchPreloadBundle() {
  await rm(path.join(root, "dist", "main", "preload"), { recursive: true, force: true });

  const ctx = await context({
    entryPoints: [
      { in: path.join(root, "main", "preload.ts"), out: "preload" },
      { in: path.join(root, "main", "preload", "islandPreload.ts"), out: "islandPreload" }
    ],
    bundle: true,
    format: "cjs",
    platform: "node",
    target: "es2022",
    outdir: path.dirname(distPreloadPath),
    external: ["electron"],
    sourcemap: true,
    tsconfig: path.join(root, "tsconfig.json")
  });

  await ctx.watch();
  return () => ctx.dispose();
}

async function watchRendererBundle() {
  const bundledReleaseNotes = await resolveLatestChangelog(root);
  const ctx = await context({
    entryPoints: [{ in: "renderer/main.tsx", out: "bundle" }, { in: "renderer/island.tsx", out: "islandBundle" }],
    bundle: true,
    format: "iife",
    platform: "browser",
    target: "es2022",
    outdir: "dist/renderer",
    jsx: "automatic",
    sourcemap: true,
    define: {
      __NORA_IS_PRODUCTION__: "false",
      __NPM_PACKAGE_VERSION__: JSON.stringify(process.env.npm_package_version ?? ""),
      __BUNDLED_RELEASE_NOTES__: JSON.stringify(bundledReleaseNotes)
    },
    tsconfig: "tsconfig.json",
    loader: {
      ".ts": "ts",
      ".tsx": "tsx"
    }
  });

  await ctx.watch();
  return () => ctx.dispose();
}

async function stopElectron() {
  const child = electronProcess;
  if (!child) return;
  electronProcess = null;
  if (child.exitCode !== null || child.signalCode !== null) return;
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Nora is still closing; finish any quit prompt before restarting development.")), 10_000);
    child.once("exit", () => { clearTimeout(timer); resolve(); });
    child.kill();
  });
}

function startElectron() {
  electronLifecycle = electronLifecycle.catch(() => undefined).then(async () => {
    await stopElectron();
    const stockElectronExe = await resolveElectronExecutable();
    // Drop a failed preparation so the next restart retries instead of replaying the same rejection.
    macDevApp ??= (isMac ? prepareMacDevApp(root, stockElectronExe) : Promise.resolve(stockElectronExe))
      .catch((error) => { macDevApp = null; throw error; });
    const electronExe = await macDevApp;
    electronProcess = spawnLongRunning(
      electronExe,
      [...(isMac ? [] : ["."]), ...forwardedElectronArgs],
      "electron",
      {
        NORA_DEV_WATCH: "1",
        ...(disableGpu ? { NORA_DISABLE_HARDWARE_ACCELERATION: "1" } : {})
      }
    );
  });
  return electronLifecycle;
}

function scheduleElectronStart() {
  if (electronProcess || startTimer) {
    return;
  }

  startTimer = setTimeout(() => {
    startTimer = null;
    void startElectron().catch((error) => {
      console.error(error);
    });
  }, 250);
}

function scheduleElectronRestart(reason = "build-change") {
  if (restartTimer) {
    clearTimeout(restartTimer);
  }

  restartTimer = setTimeout(() => {
    restartTimer = null;
    console.log(`[dev] Restarting Electron (${reason})`);
    void startElectron().catch((error) => {
      console.error(error);
    });
  }, 300);
}

/** Any emitted main-process or shared module restarts Electron, not only the entrypoints: a tool schema or service edit lands in a file main.js merely requires. */
function watchMainBuild() {
  const cleanupFns = [
    watchPolledFile(distMainPath, () => scheduleElectronRestart("dist/main/main.js")),
    watchPolledFile(distPreloadPath, () => scheduleElectronRestart("dist/main/preload.js"))
  ];
  for (const dir of [path.dirname(distMainPath), path.join(root, "dist", "shared")]) {
    try {
      const watcher = fs.watch(dir, { recursive: true }, (eventType, filename) => {
        if (typeof filename === "string" && /\.(?:c|m)?js$/.test(filename)) scheduleElectronRestart(`${eventType}:${filename}`);
      });
      watcher.on("error", (error) => console.error(`Stopped watching ${dir}`, error));
      cleanupFns.push(() => watcher.close());
    } catch (error) {
      console.error(`Could not watch ${dir}; only the entrypoints trigger restarts`, error);
    }
  }

  return () => {
    for (const cleanup of cleanupFns) {
      cleanup();
    }
  };
}

async function waitForBuildOutputs() {
  while (true) {
    try {
      await Promise.all([
        access(distMainPath),
        access(distPreloadPath),
        access(distRendererBundlePath),
        access(distRendererCssPath),
        access(distRendererIndexPath)
      ]);
      return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 150));
    }
  }
}

function loadEnvFile() {
  const envPath = path.resolve(process.cwd(), ".env");
  if (!fs.existsSync(envPath)) {
    return;
  }

  const content = fs.readFileSync(envPath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) {
      continue;
    }

    const separatorIndex = line.indexOf("=");
    if (separatorIndex <= 0) {
      continue;
    }

    const key = line.slice(0, separatorIndex).trim();
    if (!key || process.env[key] !== undefined) {
      continue;
    }

    let value = line.slice(separatorIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

loadEnvFile();

async function main() {
  if (freshStart) {
    await clearDevProfile();
  }

  const processes = [];
  const cleanupFns = [];

  processes.push(
    spawnLongRunning(
      nodeExe,
      [tscCli, "--watch", "--preserveWatchOutput"],
      "tsc"
    )
  );

  processes.push(
    spawnLongRunning(
      nodeExe,
      [tscAliasCli, "-p", "tsconfig.json", "-w"],
      "tsc-alias"
    )
  );

  processes.push(
    spawnLongRunning(
      nodeExe,
      [tailwindCli, "-i", "renderer/styles.css", "-o", "dist/renderer/styles.css", "--watch"],
      "tailwind"
    )
  );

  cleanupFns.push(await watchPreloadBundle());
  cleanupFns.push(await watchRendererBundle());
  cleanupFns.push(watchStatic());
  cleanupFns.push(watchEnvFile());

  await waitForBuildOutputs();
  scheduleElectronStart();
  cleanupFns.push(watchMainBuild());

  const shutdown = async () => {
    if (restartTimer) {
      clearTimeout(restartTimer);
    }
    if (startTimer) {
      clearTimeout(startTimer);
    }
    await electronLifecycle.catch(() => undefined);
    await stopElectron();
    for (const child of processes) {
      child.kill();
    }
    for (const cleanup of cleanupFns) {
      cleanup();
    }
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

void main().catch((error) => {
  console.error(error);
  process.exit(1);
});
