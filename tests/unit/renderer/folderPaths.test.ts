import assert from "node:assert/strict";
import test from "node:test";
import { folderBreadcrumbs } from "@/components/app/logic/folderPaths";

test("a path is split into the folders leading to it, whichever system it is on", () => {
  assert.deepEqual(folderBreadcrumbs("/"), [{ label: "/", path: "/" }]);
  assert.deepEqual(folderBreadcrumbs("/home/me"), [{ label: "/", path: "/" }, { label: "home", path: "/home" }, { label: "me", path: "/home/me" }]);
  assert.deepEqual(folderBreadcrumbs("C:\\"), [{ label: "C:", path: "C:\\" }]);
  assert.deepEqual(folderBreadcrumbs("C:\\Users\\me"), [{ label: "C:", path: "C:\\" }, { label: "Users", path: "C:\\Users" }, { label: "me", path: "C:\\Users\\me" }]);
  assert.deepEqual(folderBreadcrumbs("\\\\nas\\work\\app"), [{ label: "\\\\nas\\work", path: "\\\\nas\\work\\" }, { label: "app", path: "\\\\nas\\work\\app" }]);
  assert.deepEqual(folderBreadcrumbs("/odd\\name").at(-1), { label: "odd\\name", path: "/odd\\name" }, "a backslash is an ordinary character outside Windows");
});
