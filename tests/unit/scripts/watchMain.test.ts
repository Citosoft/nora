import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";

test("main watcher cleans up when the launcher disconnects during compilation", async (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "nora-ipc-test-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  mkdirSync(join(cwd, "main"));
  writeFileSync(join(cwd, "main/main.ts"), "export const value = 42;");
  writeFileSync(join(cwd, "tsconfig.json"), JSON.stringify({
    compilerOptions: { target: "ES2022", module: "CommonJS", rootDir: ".", outDir: "dist" },
    include: ["main/*.ts"]
  }));

  const worker = fork(resolve("scripts/watchMain.mjs"), [], {
    cwd,
    env: { ...process.env, TMPDIR: cwd, TMP: cwd, TEMP: cwd },
    execArgv: [],
    stdio: ["ignore", "pipe", "pipe", "ipc"]
  });
  const timeout = setTimeout(() => worker.kill(), 30000);
  t.after(() => clearTimeout(timeout));
  let errors = "";
  worker.stderr?.setEncoding("utf8").on("data", (text: string) => { errors += text; });
  // The first compiler status line precedes the synchronous initial build.
  worker.stdout?.once("data", () => worker.disconnect());
  const [code, signal] = await once(worker, "exit");
  assert.equal(signal, null);
  assert.equal(code, 0, errors);
  assert.deepEqual(readdirSync(cwd).filter((name) => name.startsWith("nora-watch-")), []);
});
