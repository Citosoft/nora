import { normalizeNewFileFolder, resolveNewWorkspaceFilePath, suggestNewFileFolder } from "@/components/app/logic/newWorkspaceFile";
import assert from "node:assert/strict";
import test from "node:test";

const existing = { existingFilePaths: ["src/app.ts", "README.md"], existingDirectoryPaths: ["src", "src/lib"] };

test("normalizeNewFileFolder trims separators, spaces and dot segments", () => {
  assert.equal(normalizeNewFileFolder(" /src//lib/ "), "src/lib");
  assert.equal(normalizeNewFileFolder("./src\\lib"), "src/lib");
  assert.equal(normalizeNewFileFolder(""), "");
});

test("suggestNewFileFolder offers the open file's folder, or the root", () => {
  assert.equal(suggestNewFileFolder("src/lib/util.ts"), "src/lib");
  assert.equal(suggestNewFileFolder("README.md"), "");
  assert.equal(suggestNewFileFolder(null), "");
});

test("resolveNewWorkspaceFilePath builds paths in existing, new and root folders", () => {
  assert.deepEqual(resolveNewWorkspaceFilePath({ ...existing, folder: "src/lib/", name: " util.ts " }), { ok: true, path: "src/lib/util.ts" });
  assert.deepEqual(resolveNewWorkspaceFilePath({ ...existing, folder: "docs/guides", name: "intro.md" }), { ok: true, path: "docs/guides/intro.md" });
  assert.deepEqual(resolveNewWorkspaceFilePath({ ...existing, folder: "", name: "notes.txt" }), { ok: true, path: "notes.txt" });
});

test("resolveNewWorkspaceFilePath refuses to overwrite or escape the workspace", () => {
  assert.equal(resolveNewWorkspaceFilePath({ ...existing, folder: "src", name: "app.ts" }).ok, false);
  assert.equal(resolveNewWorkspaceFilePath({ ...existing, folder: "src", name: "lib" }).ok, false);
  assert.equal(resolveNewWorkspaceFilePath({ ...existing, folder: "../outside", name: "x.ts" }).ok, false);
  assert.equal(resolveNewWorkspaceFilePath({ ...existing, folder: "README.md", name: "x.ts" }).ok, false);
  assert.equal(resolveNewWorkspaceFilePath({ ...existing, folder: "src", name: "a/b.ts" }).ok, false);
  assert.equal(resolveNewWorkspaceFilePath({ ...existing, folder: "src", name: "  " }).ok, false);
});
