import assert from "node:assert/strict";
import test from "node:test";
import {
  directoryBasename,
  isAbsoluteDirectoryPath,
  MAX_ADDITIONAL_DIRECTORIES,
  normalizeAdditionalDirectories
} from "@shared/conversations/additionalDirectories";
import { buildRunBudget } from "@shared/conversations/budget";

test("isAbsoluteDirectoryPath recognizes POSIX, Windows drive, and UNC paths", () => {
  assert.equal(isAbsoluteDirectoryPath("/Users/daniel/repo"), true);
  assert.equal(isAbsoluteDirectoryPath("C:\\repos\\app"), true);
  assert.equal(isAbsoluteDirectoryPath("D:/repos/app"), true);
  assert.equal(isAbsoluteDirectoryPath("\\\\server\\share"), true);
  assert.equal(isAbsoluteDirectoryPath("relative/path"), false);
  assert.equal(isAbsoluteDirectoryPath("   "), false);
});

test("normalizeAdditionalDirectories trims, deduplicates, strips trailing slashes, and excludes primary root", () => {
  const result = normalizeAdditionalDirectories(
    [
      "  /repo/primary/  ",
      "/repo/api/",
      "/repo/web",
      "/repo/api",
      "relative/ignored",
      "",
      "/repo/shared///"
    ],
    "/repo/primary"
  );
  assert.deepEqual(result, ["/repo/api", "/repo/web", "/repo/shared"]);
});

test("normalizeAdditionalDirectories enforces MAX_ADDITIONAL_DIRECTORIES", () => {
  const many = Array.from({ length: MAX_ADDITIONAL_DIRECTORIES + 5 }, (_, index) => `/repo/dir-${index}`);
  const result = normalizeAdditionalDirectories(many);
  assert.equal(result.length, MAX_ADDITIONAL_DIRECTORIES);
  assert.equal(result[0], "/repo/dir-0");
  assert.equal(result.at(-1), `/repo/dir-${MAX_ADDITIONAL_DIRECTORIES - 1}`);
});

test("directoryBasename returns the final path segment across POSIX and Windows paths", () => {
  assert.equal(directoryBasename("/Users/daniel/dev/nora-oss/"), "nora-oss");
  assert.equal(directoryBasename("C:\\work\\frontend\\"), "frontend");
  assert.equal(directoryBasename("/"), "/");
});

test("buildRunBudget normalizes optional USD and token task budgets", () => {
  assert.equal(buildRunBudget(undefined), undefined);
  assert.equal(buildRunBudget({ maxBudgetUsd: null, taskBudgetTokens: null }), undefined);
  assert.deepEqual(buildRunBudget({ maxBudgetUsd: 2.5 }), { maxBudgetUsd: 2.5 });
  assert.deepEqual(buildRunBudget({ taskBudgetTokens: 50_000 }), { taskBudget: { total: 50_000 } });
  assert.deepEqual(buildRunBudget({ maxBudgetUsd: 5, taskBudgetTokens: 100_000 }), {
    maxBudgetUsd: 5,
    taskBudget: { total: 100_000 }
  });
});
