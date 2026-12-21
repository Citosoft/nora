import assert from "node:assert/strict";
import { test } from "node:test";
import { accountStateSchema } from "@shared/account/contracts";
import { isAccountAdmin, resolveClerkAccountRole } from "@shared/account/roles";

test("account messages accept normalized identities without exposing provider sessions", () => {
  const parsed = accountStateSchema.safeParse({ status: "signed-in", user: { id: "user_1", name: "Daniel", imageUrl: "https://img.clerk.com/avatar.png" } });
  assert.equal(parsed.success, true);
  assert.equal(parsed.success && parsed.data.status === "signed-in" ? parsed.data.user.role : null, "member");
  const admin = accountStateSchema.safeParse({ status: "signed-in", user: { id: "user_1", name: "Daniel", imageUrl: null, role: "admin" } });
  assert.equal(admin.success, true);
  assert.equal(admin.success && isAccountAdmin(admin.data), true);
  assert.equal(accountStateSchema.safeParse({ status: "signed-out" }).success, true);
  assert.equal(accountStateSchema.safeParse({ status: "signed-in", user: { id: "user_1", name: "Daniel", imageUrl: null }, token: "secret" }).success, false);
});
test("account messages reject executable avatar URLs and malformed state", () => {
  for (const imageUrl of ["javascript:alert(1)", "file:///private/avatar", "http://example.com/avatar"]) {
    assert.equal(accountStateSchema.safeParse({ status: "signed-in", user: { id: "user_1", name: "Daniel", imageUrl } }).success, false);
  }
  assert.equal(accountStateSchema.safeParse({ status: "signed-in", user: { id: "user_1", name: "Daniel", imageUrl: null, role: "superadmin" } }).success, false);
  assert.equal(accountStateSchema.safeParse({ status: "signed-in" }).success, false);
  assert.equal(accountStateSchema.safeParse({ status: "error", message: "" }).success, false);
});
test("resolveClerkAccountRole reads admin role from Clerk publicMetadata", () => {
  assert.equal(resolveClerkAccountRole(undefined), "member");
  assert.equal(resolveClerkAccountRole(null), "member");
  assert.equal(resolveClerkAccountRole({}), "member");
  assert.equal(resolveClerkAccountRole({ role: "user" }), "member");
  assert.equal(resolveClerkAccountRole({ role: "admin" }), "admin");
  assert.equal(resolveClerkAccountRole({ role: " Admin " }), "admin");
  assert.equal(resolveClerkAccountRole({ roles: ["member", "admin"] }), "admin");
  assert.equal(resolveClerkAccountRole({ roles: ["member"] }), "member");
  assert.equal(isAccountAdmin({ status: "signed-out" }), false);
  assert.equal(isAccountAdmin({ status: "signed-in", user: { id: "u1", name: "A", imageUrl: null, role: "member" } }), false);
  assert.equal(isAccountAdmin({ status: "signed-in", user: { id: "u1", name: "A", imageUrl: null, role: "admin" } }), true);
});
