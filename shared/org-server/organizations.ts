import { z } from "zod";
import { ORG_LIMITS, ORG_SERVER_PROTOCOL_VERSION } from "./constants";
import { ORG_PERMISSIONS, orgRoleSchema } from "./roles";
import { noraUserIdSchema, serverOriginSchema } from "./serverTokens";

/** Prefixed random IDs: the prefix makes misuse visible, the body is URL-safe so IDs travel in paths and links. */
function prefixedIdSchema(prefix: string) {
  return z.string().regex(new RegExp(`^${prefix}_[A-Za-z0-9_-]{16,40}$`), `Invalid ${prefix} ID`);
}
export const orgIdSchema = prefixedIdSchema("org");
export const inviteIdSchema = prefixedIdSchema("inv");
/** The secret half of an invite link. Only its hash is stored. */
export const inviteCodeSchema = z.string().regex(/^[A-Za-z0-9_-]{24,64}$/, "Invalid invite code");

const timestampSchema = z.string().datetime();
const orgNameSchema = z.string().trim().min(1).max(ORG_LIMITS.orgNameMaxLength);
/** A lower-case email domain such as `acme.com`, used to limit who may accept an invite. */
export const emailDomainSchema = z.string().trim().toLowerCase().max(253)
  .regex(/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/, "Invalid email domain");

export const orgDiscoverySchema = z.object({
  service: z.literal("nora-org-server"),
  protocolVersion: z.number().int().positive(),
  name: z.string().min(1).max(120),
  /** Feature flags so newer desktops can tell what an older self-hosted server supports. */
  capabilities: z.array(z.string().min(1).max(64)).max(32)
}).strict();
export const ORG_SERVER_CAPABILITIES = ["orgs", "invites", "library", "approvals", "activity", "events"] as const;
export const currentOrgDiscovery = (name: string) => ({
  service: "nora-org-server" as const,
  protocolVersion: ORG_SERVER_PROTOCOL_VERSION,
  name,
  capabilities: [...ORG_SERVER_CAPABILITIES]
});

export const orgSummarySchema = z.object({
  id: orgIdSchema,
  name: orgNameSchema,
  role: orgRoleSchema,
  joinedAt: timestampSchema
}).strict();
export const listOrgsResponseSchema = z.object({ orgs: z.array(orgSummarySchema).max(ORG_LIMITS.orgsPerUser) }).strict();

export const orgMemberSchema = z.object({
  userId: noraUserIdSchema,
  email: z.string().email().max(320).nullable(),
  name: z.string().max(200).nullable(),
  role: orgRoleSchema,
  joinedAt: timestampSchema
}).strict();

export const orgSchema = z.object({
  id: orgIdSchema,
  name: orgNameSchema,
  createdAt: timestampSchema,
  createdBy: noraUserIdSchema
}).strict();

export const orgDetailSchema = z.object({
  org: orgSchema,
  you: z.object({ userId: noraUserIdSchema, role: orgRoleSchema, permissions: z.array(z.enum(ORG_PERMISSIONS)) }).strict(),
  members: z.array(orgMemberSchema).max(ORG_LIMITS.membersPerOrg)
}).strict();

export const createOrgRequestSchema = z.object({ name: orgNameSchema }).strict();
export const createOrgResponseSchema = z.object({ org: orgSummarySchema }).strict();
export const renameOrgRequestSchema = z.object({ name: orgNameSchema }).strict();
export const renameOrgResponseSchema = z.object({ org: orgSchema }).strict();
export const deleteOrgResponseSchema = z.object({ deleted: z.literal(true), orgId: orgIdSchema }).strict();
export const updateMemberRequestSchema = z.object({ role: orgRoleSchema }).strict();
export const updateMemberResponseSchema = z.object({ member: orgMemberSchema }).strict();
export const removeMemberResponseSchema = z.object({ removed: z.literal(true), userId: noraUserIdSchema }).strict();

export const inviteSchema = z.object({
  id: inviteIdSchema,
  role: orgRoleSchema.exclude(["owner"]),
  emailDomain: emailDomainSchema.nullable(),
  createdBy: noraUserIdSchema,
  createdAt: timestampSchema,
  expiresAt: timestampSchema,
  uses: z.number().int().nonnegative(),
  maxUses: z.number().int().positive().max(ORG_LIMITS.inviteMaxUses),
  revoked: z.boolean()
}).strict();
export const listInvitesResponseSchema = z.object({ invites: z.array(inviteSchema) }).strict();

export const createInviteRequestSchema = z.object({
  role: orgRoleSchema.exclude(["owner"]),
  emailDomain: emailDomainSchema.nullable().default(null),
  expiresInHours: z.number().int().min(1).max(ORG_LIMITS.inviteMaxLifetimeHours).default(24 * 7),
  maxUses: z.number().int().min(1).max(ORG_LIMITS.inviteMaxUses).default(25)
}).strict();
/** The code is returned once, at creation; the server keeps only its hash. */
export const createInviteResponseSchema = z.object({ invite: inviteSchema, code: inviteCodeSchema }).strict();
export const revokeInviteResponseSchema = z.object({ revoked: z.literal(true), inviteId: inviteIdSchema }).strict();

export const acceptInviteRequestSchema = z.object({ code: inviteCodeSchema }).strict();
export const acceptInviteResponseSchema = z.object({ org: orgSummarySchema }).strict();

/** What an invite link carries. Built and parsed by `inviteLinks.ts`; `server` is Nora Cloud unless the link names one. */
export const inviteLinkSchema = z.object({ server: serverOriginSchema, orgId: orgIdSchema, code: inviteCodeSchema }).strict();
