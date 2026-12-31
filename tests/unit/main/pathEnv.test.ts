import { buildExecutableSearchPath } from "@main/pathEnv";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

test("buildExecutableSearchPath keeps override PATH entries first", () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "nora-path-order-"));
  const secondDir = fs.mkdtempSync(path.join(os.tmpdir(), "nora-path-order-"));
  const result = buildExecutableSearchPath(
    {
      PATH: "/usr/bin:/bin",
      HOME: os.homedir()
    },
    {
      overridePath: `${tempDir}${path.delimiter}${secondDir}`,
      platform: "darwin"
    }
  );

  assert.equal(result.startsWith(`${tempDir}:${secondDir}`), true);
});

test("buildExecutableSearchPath adds recent nvm node bins on darwin", () => {
  const tempHome = fs.mkdtempSync(path.join(os.tmpdir(), "nora-path-home-"));
  const nvmRoot = path.join(tempHome, ".nvm", "versions", "node");
  const olderBin = path.join(nvmRoot, "v20.10.0", "bin");
  const newerBin = path.join(nvmRoot, "v20.11.1", "bin");
  fs.mkdirSync(olderBin, { recursive: true });
  fs.mkdirSync(newerBin, { recursive: true });

  const result = buildExecutableSearchPath(
    {
      PATH: "/usr/bin:/bin",
      HOME: tempHome
    },
    {
      platform: "darwin"
    }
  );

  assert.equal(result.includes(newerBin), true);
  assert.equal(result.includes(olderBin), true);
});

test("buildExecutableSearchPath finds a user's own tools on linux, where services start without a login shell", { skip: process.platform === "win32" }, () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "nora-path-linux-"));
  const expected = [path.join(home, ".local", "bin"), path.join(home, "bin"), path.join(home, ".nvm", "versions", "node", "v24.13.0", "bin")];
  for (const directory of expected) fs.mkdirSync(directory, { recursive: true });
  const entries = buildExecutableSearchPath({ PATH: "/usr/bin", HOME: home }, { platform: "linux" }).split(":");
  assert.equal(entries[0], "/usr/bin");
  assert.deepEqual(entries.filter((entry) => entry.startsWith(home)), expected);
  assert.ok(!entries.includes("/opt/homebrew/bin"));
  fs.rmSync(home, { recursive: true, force: true });
});
