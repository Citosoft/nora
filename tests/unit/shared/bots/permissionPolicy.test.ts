import assert from "node:assert/strict";
import test from "node:test";
import { defaultBotPermissionPolicy } from "@shared/bots/permissionPolicy";
import type { ProviderPolicy } from "@shared/types/provider/catalog.types";

const claudePolicies: ProviderPolicy[] = [
  { id: "default", label: "Ask permissions", posture: "ask" },
  { id: "auto", label: "Auto", posture: "auto" },
  { id: "accept-edits", label: "Accept edits", posture: "edits" },
  { id: "plan", label: "Plan", posture: "plan" }
];

const codexPolicies: ProviderPolicy[] = [
  { id: "read-only", label: "Read only", posture: "readOnly" },
  { id: "workspace-write", label: "Workspace edits", posture: "edits" },
  { id: "workspace-write-auto-review", label: "Workspace edits · auto-review", posture: "auto" }
];

test("write bots default to automatic permission policies across providers", () => {
  assert.equal(defaultBotPermissionPolicy(claudePolicies, "write")?.id, "auto");
  assert.equal(defaultBotPermissionPolicy(codexPolicies, "write")?.id, "workspace-write-auto-review");
});

test("read-only bots prefer read-only or plan policies", () => {
  assert.equal(defaultBotPermissionPolicy(claudePolicies, "read")?.id, "plan");
  assert.equal(defaultBotPermissionPolicy(codexPolicies, "read")?.id, "read-only");
});

test("falls back to edits, full, or first policy when auto is unavailable", () => {
  assert.equal(defaultBotPermissionPolicy([
    { id: "ask", label: "Ask", posture: "ask" },
    { id: "edits", label: "Edits", posture: "edits" }
  ], "write")?.id, "edits");
  assert.equal(defaultBotPermissionPolicy([{ id: "custom", label: "Custom" }], "write")?.id, "custom");
  assert.equal(defaultBotPermissionPolicy([], "write"), null);
});
