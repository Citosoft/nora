import { ORG_LIMITS } from "@shared/org-server/constants";
import { canChangeMemberRole, ORG_PERMISSIONS, orgRoleSchema, roleAllows } from "@shared/org-server/roles";
import { appendActivity } from "./activity";
import { nowIso, type OrgContext } from "./context";
import { OrgFailure } from "./orgFailure";
import { integer, nullableText, text } from "./rows";
import type { CreateInviteRequest, Invite, Org, OrgDetail, OrgMember, OrgSummary } from "@shared/types/org-server/organizations.types";
import type { OrgPermission, OrgRole } from "@shared/types/org-server/roles.types";
import type { Actor, InvitePreview, SqlRow } from "../types/core.types";

/** The calling member, resolved once per operation. */
export interface Membership {
  readonly org: Org;
  readonly member: OrgMember;
}

export function isInitialized(context: OrgContext): boolean {
  return context.db.all("SELECT id FROM org LIMIT 1").length > 0;
}

function loadOrg(context: OrgContext): Org {
  const row = context.db.all("SELECT * FROM org LIMIT 1")[0];
  if (row === undefined) throw new OrgFailure("not-found", "Organisation not found.");
  return { id: text(row, "id"), name: text(row, "name"), createdAt: text(row, "created_at"), createdBy: text(row, "created_by") };
}

function toMember(row: SqlRow): OrgMember {
  return {
    userId: text(row, "user_id"),
    email: nullableText(row, "email"),
    name: nullableText(row, "name"),
    role: orgRoleSchema.parse(text(row, "role")),
    joinedAt: text(row, "joined_at")
  };
}

function findMember(context: OrgContext, userId: string): OrgMember | null {
  const row = context.db.all("SELECT * FROM members WHERE user_id = ?", userId)[0];
  return row === undefined ? null : toMember(row);
}

/**
 * Resolves the caller's membership, or fails as `not-found` so non-members cannot probe which orgs exist. Keeps the
 * cached email and name in step with the caller's current token.
 */
export function requireMember(context: OrgContext, actor: Actor): Membership {
  if (!isInitialized(context)) throw new OrgFailure("not-found", "Organisation not found.");
  const member = findMember(context, actor.userId);
  if (member === null) throw new OrgFailure("not-found", "Organisation not found.");
  if (member.email !== actor.email || member.name !== actor.name) {
    context.db.run("UPDATE members SET email = ?, name = ? WHERE user_id = ?", actor.email, actor.name, actor.userId);
  }
  return { org: loadOrg(context), member: { ...member, email: actor.email, name: actor.name } };
}

export function requirePermission(context: OrgContext, actor: Actor, permission: OrgPermission): Membership {
  const membership = requireMember(context, actor);
  if (!roleAllows(membership.member.role, permission)) throw new OrgFailure("forbidden", "Your role does not allow this.");
  return membership;
}

function summary(org: Org, member: OrgMember): OrgSummary {
  return { id: org.id, name: org.name, role: member.role, joinedAt: member.joinedAt };
}

function indexUpsert(context: OrgContext, org: Org, member: OrgMember): void {
  context.effects.indexUpdates.push({ kind: "upsert", userId: member.userId, orgId: org.id, name: org.name, role: member.role,
    joinedAt: member.joinedAt });
}

function insertMember(context: OrgContext, actor: Actor, role: OrgRole): OrgMember {
  const memberCount = integer(context.db.all("SELECT COUNT(*) AS count FROM members")[0] ?? { count: 0 }, "count");
  if (memberCount >= ORG_LIMITS.membersPerOrg) throw new OrgFailure("quota", "This organisation has reached its member limit.");
  const member: OrgMember = { userId: actor.userId, email: actor.email, name: actor.name, role, joinedAt: nowIso(context) };
  context.db.run("INSERT INTO members (user_id, email, name, role, joined_at) VALUES (?, ?, ?, ?, ?)",
    member.userId, member.email, member.name, member.role, member.joinedAt);
  return member;
}

export function createOrg(context: OrgContext, actor: Actor, orgId: string, name: string): OrgSummary {
  if (isInitialized(context)) throw new OrgFailure("conflict", "Organisation already exists.");
  const org: Org = { id: orgId, name, createdAt: nowIso(context), createdBy: actor.userId };
  context.db.run("INSERT INTO org (id, name, created_at, created_by) VALUES (?, ?, ?, ?)", org.id, org.name, org.createdAt, org.createdBy);
  const owner = insertMember(context, actor, "owner");
  appendActivity(context, actor.userId, { kind: "org.created", name });
  indexUpsert(context, org, owner);
  return summary(org, owner);
}

export function orgDetail(context: OrgContext, actor: Actor): OrgDetail {
  const { org, member } = requireMember(context, actor);
  const members = context.db.all("SELECT * FROM members ORDER BY joined_at").map(toMember);
  const permissions = ORG_PERMISSIONS.filter((permission) => roleAllows(member.role, permission));
  return { org, you: { userId: member.userId, role: member.role, permissions }, members };
}

export function memberRole(context: OrgContext, userId: string): OrgRole | null {
  if (!isInitialized(context)) return null;
  return findMember(context, userId)?.role ?? null;
}

export function renameOrg(context: OrgContext, actor: Actor, name: string): Org {
  const { org } = requirePermission(context, actor, "org.manage");
  const renamed = { ...org, name };
  context.db.run("UPDATE org SET name = ? WHERE id = ?", name, org.id);
  appendActivity(context, actor.userId, { kind: "org.renamed", name });
  context.effects.events.push({ type: "org-changed" });
  for (const member of context.db.all("SELECT * FROM members").map(toMember)) {
    indexUpsert(context, renamed, member);
  }
  return renamed;
}

/** Permanently deletes an organisation and removes it from every member's index and live streams. */
export function deleteOrg(context: OrgContext, actor: Actor): { deleted: true; orgId: string } {
  const { org } = requirePermission(context, actor, "org.manage");
  const memberIds = context.db.all("SELECT user_id FROM members").map((row) => text(row, "user_id"));
  for (const table of ["installs", "library_versions", "library_items", "blobs", "invites", "approvals", "activity", "usage_records", "members", "org"]) {
    context.db.run(`DELETE FROM ${table}`);
  }
  for (const userId of memberIds) {
    context.effects.indexUpdates.push({ kind: "remove", userId, orgId: org.id });
    context.effects.removedUserIds.push(userId);
  }
  return { deleted: true, orgId: org.id };
}

function ownerCount(context: OrgContext): number {
  return integer(context.db.all("SELECT COUNT(*) AS count FROM members WHERE role = 'owner'")[0] ?? { count: 0 }, "count");
}

export function updateMemberRole(context: OrgContext, actor: Actor, userId: string, role: OrgRole): OrgMember {
  const { org, member: self } = requireMember(context, actor);
  const target = findMember(context, userId);
  if (target === null) throw new OrgFailure("not-found", "Member not found.");
  if (!canChangeMemberRole(self.role, target.role, role)) throw new OrgFailure("forbidden", "Your role does not allow this change.");
  if (target.role === role) return target;
  if (target.role === "owner" && ownerCount(context) <= 1) throw new OrgFailure("conflict", "An organisation needs at least one owner.");
  context.db.run("UPDATE members SET role = ? WHERE user_id = ?", role, userId);
  const updated = { ...target, role };
  appendActivity(context, actor.userId, { kind: "member.role-changed", userId, role });
  context.effects.events.push({ type: "org-changed" });
  indexUpsert(context, org, updated);
  return updated;
}

/** Removes a member, or lets the caller leave when `userId` is their own. */
export function removeMember(context: OrgContext, actor: Actor, userId: string): void {
  const { org, member: self } = requireMember(context, actor);
  const leaving = userId === actor.userId;
  const target = leaving ? self : findMember(context, userId);
  if (target === null) throw new OrgFailure("not-found", "Member not found.");
  if (!leaving && !canChangeMemberRole(self.role, target.role, null)) throw new OrgFailure("forbidden", "Your role does not allow this.");
  if (target.role === "owner" && ownerCount(context) <= 1) {
    throw new OrgFailure("conflict", "Make someone else an owner before the last owner leaves.");
  }
  context.db.run("DELETE FROM members WHERE user_id = ?", userId);
  context.db.run("DELETE FROM installs WHERE user_id = ?", userId);
  appendActivity(context, actor.userId, leaving ? { kind: "member.left", userId } : { kind: "member.removed", userId });
  context.effects.events.push({ type: "org-changed" });
  context.effects.indexUpdates.push({ kind: "remove", userId, orgId: org.id });
  context.effects.removedUserIds.push(userId);
}

function toInvite(row: SqlRow): Invite {
  const role = orgRoleSchema.exclude(["owner"]).parse(text(row, "role"));
  const email = nullableText(row, "email");
  return {
    id: text(row, "id"),
    role,
    ...(email !== null ? { email } : {}),
    emailDomain: nullableText(row, "email_domain"),
    createdBy: text(row, "created_by"),
    createdAt: text(row, "created_at"),
    expiresAt: text(row, "expires_at"),
    uses: integer(row, "uses"),
    maxUses: integer(row, "max_uses"),
    revoked: nullableText(row, "revoked_at") !== null
  };
}

function activeInviteCount(context: OrgContext): number {
  const row = context.db.all("SELECT COUNT(*) AS count FROM invites WHERE revoked_at IS NULL AND expires_at > ? AND uses < max_uses",
    nowIso(context))[0];
  return row === undefined ? 0 : integer(row, "count");
}

export function listInvites(context: OrgContext, actor: Actor): Invite[] {
  requirePermission(context, actor, "invites.manage");
  return context.db.all("SELECT * FROM invites ORDER BY created_at DESC LIMIT 200").map(toInvite);
}

/** The code itself never reaches the core: the caller generates it and passes only its hash. */
export function createInvite(context: OrgContext, actor: Actor, input: CreateInviteRequest, codeHash: string): Invite {
  requirePermission(context, actor, "invites.manage");
  if (input.email !== null && input.emailDomain !== null) {
    throw new OrgFailure("invalid", "Choose either a specific email or an email domain, not both.");
  }
  if (input.email !== null && input.maxUses !== 1) {
    throw new OrgFailure("invalid", "Email-locked invites are single-use.");
  }
  if (input.role === "admin" && input.email === null) {
    throw new OrgFailure("invalid", "Admin invites must be locked to a specific email address.");
  }
  if (activeInviteCount(context) >= ORG_LIMITS.activeInvitesPerOrg) {
    throw new OrgFailure("quota", "Too many active invites. Revoke some before creating more.");
  }
  const createdAt = context.clock.now();
  const invite: Invite = {
    id: context.ids.next("inv"),
    role: input.role,
    ...(input.email !== null ? { email: input.email } : {}),
    emailDomain: input.emailDomain,
    createdBy: actor.userId,
    createdAt: createdAt.toISOString(),
    expiresAt: new Date(createdAt.getTime() + input.expiresInHours * 3_600_000).toISOString(),
    uses: 0,
    maxUses: input.maxUses,
    revoked: false
  };
  context.db.run(`INSERT INTO invites (id, code_hash, role, email, email_domain, created_by, created_at, expires_at, max_uses)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`, invite.id, codeHash, invite.role, input.email, invite.emailDomain, invite.createdBy, invite.createdAt,
  invite.expiresAt, invite.maxUses);
  appendActivity(context, actor.userId, { kind: "invite.created", inviteId: invite.id, role: invite.role });
  return invite;
}

export function revokeInvite(context: OrgContext, actor: Actor, inviteId: string): void {
  requirePermission(context, actor, "invites.manage");
  const row = context.db.all("SELECT * FROM invites WHERE id = ?", inviteId)[0];
  if (row === undefined) throw new OrgFailure("not-found", "Invite not found.");
  if (nullableText(row, "revoked_at") !== null) return;
  context.db.run("UPDATE invites SET revoked_at = ? WHERE id = ?", nowIso(context), inviteId);
  appendActivity(context, actor.userId, { kind: "invite.revoked", inviteId });
}

/** Joins with an invite. Accepting again as an existing member is a no-op that does not use up the invite. */
export function acceptInvite(context: OrgContext, actor: Actor, codeHash: string): OrgSummary {
  if (!isInitialized(context)) throw new OrgFailure("not-found", "This invite is not valid.");
  const org = loadOrg(context);
  const existing = findMember(context, actor.userId);
  if (existing !== null) return summary(org, existing);

  const invite = findInviteByCode(context, codeHash);
  if (invite === null) throw new OrgFailure("not-found", "This invite is not valid.");
  const status = inviteStatus(context, invite);
  if (status !== "valid") throw new OrgFailure("forbidden", INVITE_STATUS_MESSAGES[status]);
  if (invite.email != null && !emailMatchesAddress(actor, invite.email)) {
    throw new OrgFailure("forbidden", "This invite is locked to a different verified email address.");
  }
  if (invite.emailDomain !== null && !emailMatchesDomain(actor, invite.emailDomain)) {
    throw new OrgFailure("forbidden", `This invite is only for verified @${invite.emailDomain} accounts.`);
  }

  context.db.run("UPDATE invites SET uses = uses + 1 WHERE id = ?", invite.id);
  const member = insertMember(context, actor, invite.role);
  appendActivity(context, actor.userId, { kind: "member.joined", userId: actor.userId, role: member.role });
  context.effects.events.push({ type: "org-changed" });
  indexUpsert(context, org, member);
  return summary(org, member);
}

const INVITE_STATUS_MESSAGES: Readonly<Record<"expired" | "revoked" | "used-up", string>> = {
  expired: "This invite has expired.",
  revoked: "This invite has been revoked.",
  "used-up": "This invite has been used up."
};

function findInviteByCode(context: OrgContext, codeHash: string): Invite | null {
  const row = context.db.all("SELECT * FROM invites WHERE code_hash = ?", codeHash)[0];
  return row === undefined ? null : toInvite(row);
}

function inviteStatus(context: OrgContext, invite: Invite): "valid" | "expired" | "revoked" | "used-up" {
  if (invite.revoked) return "revoked";
  if (invite.expiresAt <= nowIso(context)) return "expired";
  if (invite.uses >= invite.maxUses) return "used-up";
  return "valid";
}

/** For the public join page: whether the invite works and which org it is for. Never reveals anything without the code. */
export function previewInvite(context: OrgContext, codeHash: string): InvitePreview {
  if (!isInitialized(context)) return { status: "invalid" };
  const invite = findInviteByCode(context, codeHash);
  if (invite === null) return { status: "invalid" };
  const status = inviteStatus(context, invite);
  return status === "valid" ? { status, orgName: loadOrg(context).name, role: invite.role } : { status };
}

function emailMatchesAddress(actor: Actor, email: string): boolean {
  return actor.emailVerified && actor.email !== null && actor.email.trim().toLowerCase() === email;
}

function emailMatchesDomain(actor: Actor, domain: string): boolean {
  if (!actor.emailVerified || actor.email === null) return false;
  const at = actor.email.lastIndexOf("@");
  return at > 0 && actor.email.slice(at + 1).toLowerCase() === domain;
}
