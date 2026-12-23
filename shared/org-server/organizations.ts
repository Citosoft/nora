import { z } from "zod";
import { orgRestrictionSchema } from "./billing";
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
/** A lower-case email address such as `alex@acme.com`, used to lock an invite to one verified account. */
export const inviteEmailSchema = z.string().trim().toLowerCase().email().max(320);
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
/** Announced only by servers whose web admin is turned on. */
export const WEB_ADMIN_CAPABILITY = "web-admin";
export const currentOrgDiscovery = (name: string, options: { readonly webAdmin: boolean }) => ({
  service: "nora-org-server" as const,
  protocolVersion: ORG_SERVER_PROTOCOL_VERSION,
  name,
  capabilities: [...ORG_SERVER_CAPABILITIES, ...(options.webAdmin ? [WEB_ADMIN_CAPABILITY] : [])]
});

export const orgSummarySchema = z.object({
  id: orgIdSchema,
  name: orgNameSchema,
  role: orgRoleSchema,
  joinedAt: timestampSchema
});
export const listOrgsResponseSchema = z.object({ orgs: z.array(orgSummarySchema).max(ORG_LIMITS.orgsPerUser) });

export const orgMemberSchema = z.object({
  userId: noraUserIdSchema,
  email: z.string().email().max(320).nullable(),
  name: z.string().max(200).nullable(),
  role: orgRoleSchema,
  joinedAt: timestampSchema
});

export const orgSchema = z.object({
  id: orgIdSchema,
  name: orgNameSchema,
  createdAt: timestampSchema,
  createdBy: noraUserIdSchema
});

export const orgDetailSchema = z.object({
  org: orgSchema,
  you: z.object({ userId: noraUserIdSchema, role: orgRoleSchema, permissions: z.array(z.enum(ORG_PERMISSIONS)) }),
  members: z.array(orgMemberSchema).max(ORG_LIMITS.membersPerOrg),
  /** Only on servers that charge, and only while it applies. */
  restriction: orgRestrictionSchema.optional()
});

export const createOrgRequestSchema = z.object({ name: orgNameSchema }).strict();
export const createOrgResponseSchema = z.object({ org: orgSummarySchema });
export const renameOrgRequestSchema = z.object({ name: orgNameSchema }).strict();
export const renameOrgResponseSchema = z.object({ org: orgSchema });
export const deleteOrgResponseSchema = z.object({ deleted: z.literal(true), orgId: orgIdSchema });
export const updateMemberRequestSchema = z.object({ role: orgRoleSchema }).strict();
export const updateMemberResponseSchema = z.object({ member: orgMemberSchema });
export const removeMemberResponseSchema = z.object({ removed: z.literal(true), userId: noraUserIdSchema });

export const inviteSchema = z.object({
  id: inviteIdSchema,
  role: orgRoleSchema.exclude(["owner"]),
  /** Omitted when not email-locked so older desktop clients with strict response schemas still parse non-email invites. */
  email: inviteEmailSchema.nullable().optional(),
  emailDomain: emailDomainSchema.nullable(),
  createdBy: noraUserIdSchema,
  createdAt: timestampSchema,
  expiresAt: timestampSchema,
  uses: z.number().int().nonnegative(),
  maxUses: z.number().int().positive().max(ORG_LIMITS.inviteMaxUses),
  revoked: z.boolean()
});
export const listInvitesResponseSchema = z.object({ invites: z.array(inviteSchema) });

export const createInviteRequestSchema = z.object({
  role: orgRoleSchema.exclude(["owner"]),
  email: inviteEmailSchema.nullable().default(null),
  emailDomain: emailDomainSchema.nullable().default(null),
  expiresInHours: z.number().int().min(1).max(ORG_LIMITS.inviteMaxLifetimeHours).default(24 * 7),
  maxUses: z.number().int().min(1).max(ORG_LIMITS.inviteMaxUses).default(1)
}).strict().superRefine((value, ctx) => {
  if (value.email !== null && value.emailDomain !== null) {
    ctx.addIssue({ code: "custom", path: ["emailDomain"], message: "Choose either a specific email or an email domain, not both." });
  }
  if (value.email !== null && value.maxUses !== 1) {
    ctx.addIssue({ code: "custom", path: ["maxUses"], message: "Email-locked invites are single-use." });
  }
  if (value.role === "admin" && value.email === null) {
    ctx.addIssue({ code: "custom", path: ["email"], message: "Admin invites must be locked to a specific email address." });
  }
});
/** The code is returned once, at creation; the server keeps only its hash. */
export const createInviteResponseSchema = z.object({ invite: inviteSchema, code: inviteCodeSchema });
export const revokeInviteResponseSchema = z.object({ revoked: z.literal(true), inviteId: inviteIdSchema });

export const acceptInviteRequestSchema = z.object({ code: inviteCodeSchema }).strict();
export const acceptInviteResponseSchema = z.object({ org: orgSummarySchema });

/** What someone holding an invite's code may learn before joining: the organisation and role while it works, else why not. */
export const invitePreviewSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("valid"), orgName: orgNameSchema, role: orgRoleSchema }).strict(),
  z.object({ status: z.enum(["expired", "revoked", "used-up", "invalid"]) }).strict()
]);
export const previewInviteResponseSchema = z.object({ preview: invitePreviewSchema }).strict();

/** What an invite link carries. Built and parsed by `inviteLinks.ts`; `server` is Nora Cloud unless the link names one. */
export const inviteLinkSchema = z.object({ server: serverOriginSchema, orgId: orgIdSchema, code: inviteCodeSchema }).strict();
