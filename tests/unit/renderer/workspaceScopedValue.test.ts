import assert from "node:assert/strict";
import test from "node:test";
import { readWorkspaceScopedValue } from "@/components/app/logic/workspaceScopedValue";

test("readWorkspaceScopedValue returns the cached value only when the active scope matches", () => {
  const entry = { scopeKey: "workspace-a", value: { repo: "org/app-a" } };

  assert.deepEqual(readWorkspaceScopedValue(entry, "workspace-a"), { repo: "org/app-a" });
  assert.equal(readWorkspaceScopedValue(entry, "workspace-b"), null);
  assert.equal(readWorkspaceScopedValue(entry, null), null);
  assert.equal(readWorkspaceScopedValue(null, "workspace-a"), null);
});
