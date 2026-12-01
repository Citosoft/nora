import { buildFileEditorBreadcrumbs, splitDisplayPath } from "@/components/app/logic/fileEditorPath";
import assert from "node:assert/strict";
import test from "node:test";

test("buildFileEditorBreadcrumbs splits repo-relative paths into breadcrumb segments", () => {
  assert.deepEqual(
    buildFileEditorBreadcrumbs("renderer/components/app/panels/FileEditorPanel.tsx"),
    ["renderer", "components", "app", "panels", "FileEditorPanel.tsx"]
  );
});

test("buildFileEditorBreadcrumbs normalizes Windows separators and ignores duplicate slashes", () => {
  assert.deepEqual(
    buildFileEditorBreadcrumbs("renderer\\components//app\\panels\\FileEditorPanel.tsx"),
    ["renderer", "components", "app", "panels", "FileEditorPanel.tsx"]
  );
});

test("splitDisplayPath separates Unix and Windows directories from their leaf names", () => {
  assert.deepEqual(splitDisplayPath("/Users/daniel/dev/nora-oss"), { prefix: "/Users/daniel/dev/", leaf: "nora-oss" });
  assert.deepEqual(splitDisplayPath("/Users/daniel/dev/nora-oss/"), { prefix: "/Users/daniel/dev/", leaf: "nora-oss" });
  assert.deepEqual(splitDisplayPath("C:\\Users\\daniel\\repo\\"), { prefix: "C:\\Users\\daniel\\", leaf: "repo" });
  assert.deepEqual(splitDisplayPath("/"), { prefix: "", leaf: "/" });
  assert.deepEqual(splitDisplayPath("repo"), { prefix: "", leaf: "repo" });
});
