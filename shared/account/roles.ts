import type { AccountRole, AccountState } from "@shared/types/account/account.types";

const ADMIN_ROLE_NAME = "admin";

function isAdminValue(value: unknown): boolean {
  return typeof value === "string" && value.trim().toLowerCase() === ADMIN_ROLE_NAME;
}

/**
 * Resolves Nora's account-level role from Clerk user `publicMetadata`.
 * Clerk does not have a built-in global user role, so admins are configured in the Clerk Dashboard
 * (or Backend API) by setting `publicMetadata` to `{ "role": "admin" }` (or including `"admin"` in `roles`).
 * `publicMetadata` is read-only from the client.
 */
export function resolveClerkAccountRole(publicMetadata: unknown): AccountRole {
  if (typeof publicMetadata !== "object" || publicMetadata === null) return "member";
  const record = publicMetadata as Record<string, unknown>;
  if (isAdminValue(record.role)) return "admin";
  if (Array.isArray(record.roles) && record.roles.some(isAdminValue)) return "admin";
  return "member";
}

export function isAccountAdmin(state: AccountState): boolean {
  return state.status === "signed-in" && state.user.role === "admin";
}
