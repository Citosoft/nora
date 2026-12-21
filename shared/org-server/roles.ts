import { z } from "zod";
import type { OrgPermission, OrgRole } from "@shared/types/org-server/roles.types";

/** Ordered from most to least privileged. */
export const ORG_ROLES = ["owner", "admin", "builder", "member"] as const;
export const orgRoleSchema = z.enum(ORG_ROLES);

export const ORG_PERMISSIONS = [
  "org.manage",
  "members.manage",
  "invites.manage",
  "library.publish",
  "library.moderate",
  "approvals.request",
  "policy.manage",
  /** See every member's AI usage; without it a member's usage summary covers only themselves. */
  "usage.view"
] as const;

/**
 * Single source of truth for what each role may do. The org server enforces it; the desktop reads it only to hide
 * controls a member cannot use. Reading the library and activity, installing, and answering approvals addressed to
 * you are open to every member and are not listed.
 */
const ROLE_PERMISSIONS: Readonly<Record<OrgRole, readonly OrgPermission[]>> = {
  owner: ["org.manage", "members.manage", "invites.manage", "library.publish", "library.moderate", "approvals.request", "policy.manage", "usage.view"],
  admin: ["members.manage", "invites.manage", "library.publish", "library.moderate", "approvals.request", "policy.manage", "usage.view"],
  builder: ["library.publish", "approvals.request"],
  member: ["approvals.request"]
};

export function roleAllows(role: OrgRole, permission: OrgPermission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

export function orgRoleRank(role: OrgRole): number {
  return ORG_ROLES.indexOf(role);
}

/**
 * Whether `actor` may give `target` the role `nextRole` (or remove them when `nextRole` is null). Only owners touch
 * owners or grant ownership; admins manage builders and members and may promote them up to admin. Keeping at least
 * one owner is enforced by the org server, which knows the member count.
 */
export function canChangeMemberRole(actor: OrgRole, target: OrgRole, nextRole: OrgRole | null): boolean {
  if (!roleAllows(actor, "members.manage")) return false;
  if (actor === "owner") return true;
  if (nextRole === "owner") return false;
  return orgRoleRank(target) > orgRoleRank(actor);
}
