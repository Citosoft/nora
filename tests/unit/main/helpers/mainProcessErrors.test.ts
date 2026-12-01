import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";

const handlerPath = require.resolve("../../../../main/helpers/mainProcessErrors");

test("an uncaught error during startup logs the failure and exits with active handles", () => {
  const result = spawnSync(process.execPath, ["--eval", `
    require(${JSON.stringify(handlerPath)});
    setInterval(() => {}, 1000);
    throw new Error("startup failure");
  `], { encoding: "utf8", timeout: 5000 });

  assert.ifError(result.error);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /^Fatal main process error \(uncaught-exception\): /);
  assert.match(result.stderr, /Error: startup failure/);
});

test("an unhandled rejection exits even when the error reporter throws", () => {
  const result = spawnSync(process.execPath, ["--eval", `
    const { setMainProcessErrorReporter } = require(${JSON.stringify(handlerPath)});
    const assert = require("node:assert/strict");
    const { writeSync } = require("node:fs");
    setMainProcessErrorReporter((source, error, context) => {
      assert.deepEqual([source, error, context], ["main", "startup rejection", "unhandled-rejection"]);
      writeSync(1, "reported");
      throw new Error("reporter failure");
    });
    setInterval(() => {}, 1000);
    Promise.reject("startup rejection");
  `], { encoding: "utf8", timeout: 5000 });

  assert.ifError(result.error);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "reported");
  assert.match(result.stderr, /Fatal main process error \(unhandled-rejection\): 'startup rejection'/);
});
