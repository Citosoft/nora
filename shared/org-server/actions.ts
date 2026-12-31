import { z } from "zod";
import { activityFilterSchema, listActivityResponseSchema } from "./activity";
import {
  approvalEnvelopeSchema,
  approvalIdSchema,
  approvalListScopeSchema,
  createApprovalRequestSchema,
  listApprovalsResponseSchema,
  respondApprovalRequestSchema
} from "./approvals";
import { billingRedirectSchema, orgBillingSchema, plusBillingSchema } from "./billing";
import { ORG_LIMITS } from "./constants";
import {
  libraryItemIdSchema,
  libraryItemResponseSchema,
  libraryVersionBodyResponseSchema,
  listLibraryResponseSchema,
  publishLibraryItemRequestSchema,
  publishLibraryItemResponseSchema,
  recordInstallRequestSchema,
  recordInstallResponseSchema,
  removeLibraryItemResponseSchema
} from "./library";
import {
  acceptInviteResponseSchema,
  createInviteRequestSchema,
  createInviteResponseSchema,
  createOrgRequestSchema,
  createOrgResponseSchema,
  deleteOrgResponseSchema,
  inviteCodeSchema,
  inviteIdSchema,
  listInvitesResponseSchema,
  listOrgsResponseSchema,
  orgDetailSchema,
  orgIdSchema,
  previewInviteResponseSchema,
  removeMemberResponseSchema,
  renameOrgRequestSchema,
  renameOrgResponseSchema,
  revokeInviteResponseSchema,
  updateMemberRequestSchema,
  updateMemberResponseSchema
} from "./organizations";
import { orgPolicyEnvelopeSchema, updateOrgPolicyRequestSchema } from "./policies";
import { noraUserIdSchema } from "./serverTokens";
import {
  addSharedThreadParticipantsRequestSchema,
  createSharedThreadRequestSchema,
  deleteSharedThreadResponseSchema,
  listSharedThreadsResponseSchema,
  markSharedThreadReadRequestSchema,
  markSharedThreadReadResponseSchema,
  postSharedThreadMessagesRequestSchema,
  postSharedThreadMessagesResponseSchema,
  sharedThreadDetailResponseSchema,
  sharedThreadIdSchema,
  sharedThreadParticipantsResponseSchema
} from "./threads";
import { ingestUsageRequestSchema, ingestUsageResponseSchema, usageSummaryQuerySchema, usageSummarySchema } from "./usage";
import type { OrgAction, OrgActionKind, OrgActionResult, OrgHttpRequest } from "@shared/types/org-server/actions.types";

/**
 * Every signed-in call a Nora desktop makes to an org server, as data. Each action maps to one HTTP request
 * (`orgActionHttp`) and one response schema (`ORG_ACTION_RESULT_SCHEMAS`), so the route table and the contracts
 * live together and the desktop client, IPC and renderer share them.
 */
export const ORG_API_PREFIX = "/v1/orgs";
/** The caller's own Nora Plus, on Nora Cloud only. */
export const PLUS_API_PREFIX = "/v1/plus";

const orgId = orgIdSchema;
const itemId = libraryItemIdSchema;
const approvalId = approvalIdSchema;
const threadId = sharedThreadIdSchema;

export const orgActionSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("list-orgs") }).strict(),
  z.object({ kind: z.literal("create-org"), input: createOrgRequestSchema }).strict(),
  z.object({ kind: z.literal("org-detail"), orgId }).strict(),
  z.object({ kind: z.literal("rename-org"), orgId, input: renameOrgRequestSchema }).strict(),
  z.object({ kind: z.literal("delete-org"), orgId }).strict(),
  z.object({ kind: z.literal("get-plus") }).strict(),
  z.object({ kind: z.literal("open-plus-checkout") }).strict(),
  z.object({ kind: z.literal("open-plus-portal") }).strict(),
  z.object({ kind: z.literal("get-billing"), orgId }).strict(),
  /** Both open a page on the payment provider's site. */
  z.object({ kind: z.literal("open-checkout"), orgId }).strict(),
  z.object({ kind: z.literal("open-billing-portal"), orgId }).strict(),
  z.object({ kind: z.literal("update-member"), orgId, userId: noraUserIdSchema, input: updateMemberRequestSchema }).strict(),
  /** Removing yourself is how a member leaves. */
  z.object({ kind: z.literal("remove-member"), orgId, userId: noraUserIdSchema }).strict(),
  z.object({ kind: z.literal("list-invites"), orgId }).strict(),
  z.object({ kind: z.literal("create-invite"), orgId, input: createInviteRequestSchema }).strict(),
  z.object({ kind: z.literal("revoke-invite"), orgId, inviteId: inviteIdSchema }).strict(),
  z.object({ kind: z.literal("accept-invite"), orgId, code: inviteCodeSchema }).strict(),
  z.object({ kind: z.literal("preview-invite"), orgId, code: inviteCodeSchema }).strict(),
  z.object({ kind: z.literal("list-library"), orgId }).strict(),
  z.object({ kind: z.literal("library-item"), orgId, itemId }).strict(),
  z.object({ kind: z.literal("library-version"), orgId, itemId, version: z.number().int().positive() }).strict(),
  z.object({ kind: z.literal("publish"), orgId, input: publishLibraryItemRequestSchema }).strict(),
  z.object({ kind: z.literal("record-install"), orgId, itemId, input: recordInstallRequestSchema }).strict(),
  z.object({ kind: z.literal("remove-library-item"), orgId, itemId }).strict(),
  z.object({ kind: z.literal("list-approvals"), orgId, scope: approvalListScopeSchema }).strict(),
  z.object({ kind: z.literal("create-approval"), orgId, input: createApprovalRequestSchema }).strict(),
  z.object({ kind: z.literal("get-approval"), orgId, approvalId }).strict(),
  z.object({ kind: z.literal("respond-approval"), orgId, approvalId, input: respondApprovalRequestSchema }).strict(),
  z.object({ kind: z.literal("cancel-approval"), orgId, approvalId }).strict(),
  z.object({ kind: z.literal("get-policy"), orgId }).strict(),
  z.object({ kind: z.literal("update-policy"), orgId, input: updateOrgPolicyRequestSchema }).strict(),
  z.object({ kind: z.literal("ingest-usage"), orgId, input: ingestUsageRequestSchema }).strict(),
  z.object({ kind: z.literal("usage-summary"), orgId, query: usageSummaryQuerySchema }).strict(),
  z.object({
    kind: z.literal("list-activity"),
    orgId,
    /** Sequence to page back from; null for the newest events. */
    before: z.number().int().positive().nullable(),
    limit: z.number().int().min(1).max(ORG_LIMITS.activityPageMaxSize),
    filter: activityFilterSchema.optional()
  }).strict(),
  z.object({ kind: z.literal("list-threads"), orgId }).strict(),
  z.object({ kind: z.literal("create-thread"), orgId, input: createSharedThreadRequestSchema }).strict(),
  z.object({
    kind: z.literal("get-thread"),
    orgId,
    threadId,
    afterSeq: z.number().int().nonnegative().optional()
  }).strict(),
  z.object({ kind: z.literal("post-thread-messages"), orgId, threadId, input: postSharedThreadMessagesRequestSchema }).strict(),
  z.object({ kind: z.literal("add-thread-participants"), orgId, threadId, input: addSharedThreadParticipantsRequestSchema }).strict(),
  z.object({ kind: z.literal("remove-thread-participant"), orgId, threadId, userId: noraUserIdSchema }).strict(),
  z.object({ kind: z.literal("mark-thread-read"), orgId, threadId, input: markSharedThreadReadRequestSchema }).strict(),
  z.object({ kind: z.literal("delete-thread"), orgId, threadId }).strict()
]);

export const ORG_ACTION_RESULT_SCHEMAS = {
  "list-orgs": listOrgsResponseSchema,
  "create-org": createOrgResponseSchema,
  "org-detail": orgDetailSchema,
  "rename-org": renameOrgResponseSchema,
  "delete-org": deleteOrgResponseSchema,
  "get-plus": plusBillingSchema,
  "open-plus-checkout": billingRedirectSchema,
  "open-plus-portal": billingRedirectSchema,
  "get-billing": orgBillingSchema,
  "open-checkout": billingRedirectSchema,
  "open-billing-portal": billingRedirectSchema,
  "update-member": updateMemberResponseSchema,
  "remove-member": removeMemberResponseSchema,
  "list-invites": listInvitesResponseSchema,
  "create-invite": createInviteResponseSchema,
  "revoke-invite": revokeInviteResponseSchema,
  "accept-invite": acceptInviteResponseSchema,
  "preview-invite": previewInviteResponseSchema,
  "list-library": listLibraryResponseSchema,
  "library-item": libraryItemResponseSchema,
  "library-version": libraryVersionBodyResponseSchema,
  publish: publishLibraryItemResponseSchema,
  "record-install": recordInstallResponseSchema,
  "remove-library-item": removeLibraryItemResponseSchema,
  "list-approvals": listApprovalsResponseSchema,
  "create-approval": approvalEnvelopeSchema,
  "get-approval": approvalEnvelopeSchema,
  "respond-approval": approvalEnvelopeSchema,
  "cancel-approval": approvalEnvelopeSchema,
  "get-policy": orgPolicyEnvelopeSchema,
  "update-policy": orgPolicyEnvelopeSchema,
  "ingest-usage": ingestUsageResponseSchema,
  "usage-summary": usageSummarySchema,
  "list-activity": listActivityResponseSchema,
  "list-threads": listSharedThreadsResponseSchema,
  "create-thread": sharedThreadDetailResponseSchema,
  "get-thread": sharedThreadDetailResponseSchema,
  "post-thread-messages": postSharedThreadMessagesResponseSchema,
  "add-thread-participants": sharedThreadParticipantsResponseSchema,
  "remove-thread-participant": sharedThreadParticipantsResponseSchema,
  "mark-thread-read": markSharedThreadReadResponseSchema,
  "delete-thread": deleteSharedThreadResponseSchema
} as const satisfies Record<OrgActionKind, z.ZodType>;

/**
 * Validates a server response for `kind`. The table is keyed by kind, so the schema at `kind` produces exactly
 * `OrgActionResult<K>`; TypeScript cannot correlate a generic key with a mapped value, hence the one cast.
 */
export function parseOrgActionResult<K extends OrgActionKind>(kind: K, input: unknown): OrgActionResult<K> | null {
  const result = ORG_ACTION_RESULT_SCHEMAS[kind].safeParse(input);
  return result.success ? (result.data as OrgActionResult<K>) : null;
}

const segment = encodeURIComponent;
const orgPath = (id: string, ...rest: readonly string[]): string =>
  [ORG_API_PREFIX, segment(id), ...rest.map(segment)].join("/");

/** The HTTP request an action becomes. Paths are relative to the server origin. */
export function orgActionHttp(action: OrgAction): OrgHttpRequest {
  switch (action.kind) {
    case "list-orgs": return { method: "GET", path: ORG_API_PREFIX, body: null };
    case "create-org": return { method: "POST", path: ORG_API_PREFIX, body: action.input };
    case "org-detail": return { method: "GET", path: orgPath(action.orgId), body: null };
    case "rename-org": return { method: "PATCH", path: orgPath(action.orgId), body: action.input };
    case "delete-org": return { method: "DELETE", path: orgPath(action.orgId), body: null };
    case "get-plus": return { method: "GET", path: PLUS_API_PREFIX, body: null };
    case "open-plus-checkout": return { method: "POST", path: `${PLUS_API_PREFIX}/checkout`, body: null };
    case "open-plus-portal": return { method: "POST", path: `${PLUS_API_PREFIX}/portal`, body: null };
    case "get-billing": return { method: "GET", path: orgPath(action.orgId, "billing"), body: null };
    case "open-checkout": return { method: "POST", path: orgPath(action.orgId, "billing", "checkout"), body: null };
    case "open-billing-portal": return { method: "POST", path: orgPath(action.orgId, "billing", "portal"), body: null };
    case "update-member": return { method: "PATCH", path: orgPath(action.orgId, "members", action.userId), body: action.input };
    case "remove-member": return { method: "DELETE", path: orgPath(action.orgId, "members", action.userId), body: null };
    case "list-invites": return { method: "GET", path: orgPath(action.orgId, "invites"), body: null };
    case "create-invite": return { method: "POST", path: orgPath(action.orgId, "invites"), body: action.input };
    case "revoke-invite": return { method: "DELETE", path: orgPath(action.orgId, "invites", action.inviteId), body: null };
    case "accept-invite": return { method: "POST", path: orgPath(action.orgId, "join"), body: { code: action.code } };
    case "preview-invite": return { method: "POST", path: orgPath(action.orgId, "join", "preview"), body: { code: action.code } };
    case "list-library": return { method: "GET", path: orgPath(action.orgId, "library"), body: null };
    case "library-item": return { method: "GET", path: orgPath(action.orgId, "library", action.itemId), body: null };
    case "library-version":
      return { method: "GET", path: orgPath(action.orgId, "library", action.itemId, "versions", String(action.version)), body: null };
    case "publish": return { method: "POST", path: orgPath(action.orgId, "library"), body: action.input };
    case "record-install": return { method: "POST", path: orgPath(action.orgId, "library", action.itemId, "installs"), body: action.input };
    case "remove-library-item": return { method: "DELETE", path: orgPath(action.orgId, "library", action.itemId), body: null };
    case "list-approvals":
      return { method: "GET", path: `${orgPath(action.orgId, "approvals")}?${new URLSearchParams({ scope: action.scope })}`, body: null };
    case "create-approval": return { method: "POST", path: orgPath(action.orgId, "approvals"), body: action.input };
    case "get-approval": return { method: "GET", path: orgPath(action.orgId, "approvals", action.approvalId), body: null };
    case "respond-approval":
      return { method: "POST", path: orgPath(action.orgId, "approvals", action.approvalId, "respond"), body: action.input };
    case "cancel-approval": return { method: "POST", path: orgPath(action.orgId, "approvals", action.approvalId, "cancel"), body: null };
    case "get-policy": return { method: "GET", path: orgPath(action.orgId, "policy"), body: null };
    case "update-policy": return { method: "PATCH", path: orgPath(action.orgId, "policy"), body: action.input };
    case "ingest-usage": return { method: "POST", path: orgPath(action.orgId, "usage"), body: action.input };
    case "usage-summary":
      return { method: "GET", path: `${orgPath(action.orgId, "usage", "summary")}?${new URLSearchParams(action.query)}`, body: null };
    case "list-activity": {
      const query = new URLSearchParams({ limit: String(action.limit) });
      if (action.filter?.category !== undefined) query.set("category", action.filter.category);
      if (action.filter?.memberId !== undefined) query.set("memberId", action.filter.memberId);
      if (action.before !== null) query.set("before", String(action.before));
      return { method: "GET", path: `${orgPath(action.orgId, "activity")}?${query}`, body: null };
    }
    case "list-threads": return { method: "GET", path: orgPath(action.orgId, "threads"), body: null };
    case "create-thread": return { method: "POST", path: orgPath(action.orgId, "threads"), body: action.input };
    case "get-thread": {
      const base = orgPath(action.orgId, "threads", action.threadId);
      const path = action.afterSeq !== undefined ? `${base}?${new URLSearchParams({ afterSeq: String(action.afterSeq) })}` : base;
      return { method: "GET", path, body: null };
    }
    case "post-thread-messages":
      return { method: "POST", path: orgPath(action.orgId, "threads", action.threadId, "messages"), body: action.input };
    case "add-thread-participants":
      return { method: "POST", path: orgPath(action.orgId, "threads", action.threadId, "participants"), body: action.input };
    case "remove-thread-participant":
      return { method: "DELETE", path: orgPath(action.orgId, "threads", action.threadId, "participants", action.userId), body: null };
    case "mark-thread-read":
      return { method: "POST", path: orgPath(action.orgId, "threads", action.threadId, "read"), body: action.input };
    case "delete-thread":
      return { method: "DELETE", path: orgPath(action.orgId, "threads", action.threadId), body: null };
  }
}

/** The live events socket for one org. */
export const orgEventsPath = (id: string): string => orgPath(id, "events");
