import { z } from "zod";
import { approvalDecisionSchema, approvalIdSchema } from "./approvals";
import { ORG_LIMITS } from "./constants";
import { libraryItemIdSchema, libraryKindSchema } from "./library";
import { inviteIdSchema } from "./organizations";
import { orgRoleSchema } from "./roles";
import { noraUserIdSchema } from "./serverTokens";

/**
 * The org activity feed: an append-only record of who did what. It holds actions and IDs, never conversation or
 * connector content, and doubles as the prototype's audit trail.
 */
/** `itemKind`, not `kind`: `kind` is the payload discriminator. */
const libraryRef = { itemId: libraryItemIdSchema, itemKind: libraryKindSchema, name: z.string().max(ORG_LIMITS.libraryNameMaxLength) };

export const activityPayloadSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("org.created"), name: z.string() }).strict(),
  z.object({ kind: z.literal("org.renamed"), name: z.string() }).strict(),
  z.object({ kind: z.literal("member.joined"), userId: noraUserIdSchema, role: orgRoleSchema }).strict(),
  z.object({ kind: z.literal("member.role-changed"), userId: noraUserIdSchema, role: orgRoleSchema }).strict(),
  z.object({ kind: z.literal("member.removed"), userId: noraUserIdSchema }).strict(),
  z.object({ kind: z.literal("member.left"), userId: noraUserIdSchema }).strict(),
  z.object({ kind: z.literal("invite.created"), inviteId: inviteIdSchema, role: orgRoleSchema }).strict(),
  z.object({ kind: z.literal("invite.revoked"), inviteId: inviteIdSchema }).strict(),
  z.object({ kind: z.literal("library.published"), ...libraryRef, version: z.number().int().positive() }).strict(),
  z.object({ kind: z.literal("library.installed"), ...libraryRef, version: z.number().int().positive() }).strict(),
  z.object({ kind: z.literal("library.removed"), ...libraryRef }).strict(),
  z.object({ kind: z.literal("approval.requested"), approvalId: approvalIdSchema, title: z.string() }).strict(),
  z.object({ kind: z.literal("approval.responded"), approvalId: approvalIdSchema, title: z.string(), decision: approvalDecisionSchema }).strict(),
  z.object({ kind: z.literal("approval.expired"), approvalId: approvalIdSchema, title: z.string() }).strict(),
  z.object({ kind: z.literal("approval.cancelled"), approvalId: approvalIdSchema, title: z.string() }).strict(),
  z.object({ kind: z.literal("policy.updated"), ruleCount: z.number().int().nonnegative() }).strict()
]);

export const activityEventSchema = z.object({
  seq: z.number().int().positive(),
  at: z.string().datetime(),
  /** Null for events the server itself causes, such as an approval expiring. */
  actorId: noraUserIdSchema.nullable(),
  payload: activityPayloadSchema
}).strict();

export const listActivityResponseSchema = z.object({
  events: z.array(activityEventSchema).max(ORG_LIMITS.activityPageMaxSize),
  /** Pass as `before` to load older events; null when there are none. */
  nextBefore: z.number().int().positive().nullable()
}).strict();
