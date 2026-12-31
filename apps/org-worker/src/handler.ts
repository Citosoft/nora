import { approvalEnvelopeSchema, approvalIdSchema, approvalListScopeSchema, createApprovalRequestSchema, listApprovalsResponseSchema,
  respondApprovalRequestSchema } from "@shared/org-server/approvals";
import { listActivityQuerySchema, listActivityResponseSchema } from "@shared/org-server/activity";
import { buildApprovalAppLink } from "@shared/org-server/approvalLinks";
import { buildThreadAppLink } from "@shared/org-server/threadLinks";
import { NORA_DOWNLOAD_URL, ORG_LIMITS } from "@shared/org-server/constants";
import { buildInviteAppLink } from "@shared/org-server/inviteLinks";
import { orgBillingSchema } from "@shared/org-server/billing";
import { orgPolicyEnvelopeSchema, updateOrgPolicyRequestSchema } from "@shared/org-server/policies";
import {
  libraryDefinitionSchema,
  libraryItemIdSchema,
  libraryItemResponseSchema,
  libraryItemSchema,
  libraryVersionBodyResponseSchema,
  libraryVersionSchema,
  listLibraryResponseSchema,
  publishLibraryItemRequestSchema,
  publishLibraryItemResponseSchema,
  recordInstallRequestSchema,
  recordInstallResponseSchema,
  removeLibraryItemResponseSchema
} from "@shared/org-server/library";
import {
  acceptInviteRequestSchema,
  acceptInviteResponseSchema,
  createInviteRequestSchema,
  createInviteResponseSchema,
  createOrgRequestSchema,
  currentOrgDiscovery,
  deleteOrgResponseSchema,
  inviteCodeSchema,
  inviteIdSchema,
  listInvitesResponseSchema,
  listOrgsResponseSchema,
  orgDetailSchema,
  orgDiscoverySchema,
  orgIdSchema,
  previewInviteResponseSchema,
  createOrgResponseSchema,
  removeMemberResponseSchema,
  renameOrgRequestSchema,
  renameOrgResponseSchema,
  revokeInviteResponseSchema,
  updateMemberRequestSchema,
  updateMemberResponseSchema
} from "@shared/org-server/organizations";
import { noraUserIdSchema } from "@shared/org-server/serverTokens";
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
} from "@shared/org-server/threads";
import { ingestUsageRequestSchema, ingestUsageResponseSchema, usageSummaryQuerySchema, usageSummarySchema } from "@shared/org-server/usage";
import { z } from "zod";
import { extractBearerToken } from "./auth/serverTokenVerifier";
import { OrgFailure } from "./core/orgFailure";
import { readJsonBody, readQuery, pathId } from "./http/body";
import { plusBillingResponse, plusCheckoutResponse, plusPortalResponse } from "./http/plus";
import { billingCheckoutResponse, billingPortalResponse, closeBilling, loadBilling, requireBilling } from "./http/billing";
import { canonicalJson, sha256Hex } from "./http/canonicalJson";
import { approvePageResponse } from "./http/approvePage";
import { joinPageResponse } from "./http/joinPage";
import { threadPageResponse } from "./http/threadPage";
import { contractResponse, errorResponse } from "./http/responses";
import { webAdminJoinPath, webAdminOrgPath } from "@shared/org-server/webAdmin";
import { webAdminResponse } from "./http/webAdmin";
import { matchRoute } from "./router";
import type { BilledOrg } from "./types/billing.types";
import type { Actor, MembershipIndexUpdate } from "./types/core.types";
import type { OrgHandlerDeps } from "./types/handler.types";
import type { OrgOperation } from "./types/operations.types";
import type { OrgRoute } from "./types/router.types";

/** What `get-library-version` returns from the org, before the body is parsed for the response. */
const versionBodyValueSchema = z.object({ item: libraryItemSchema, version: libraryVersionSchema, body: z.string() });

/** What `billed-org` returns from the org. */
const billedOrgSchema = z.object({ orgId: orgIdSchema, name: z.string(), people: z.number().int().positive(), createdAt: z.string() });

export function createOrgHandler(deps: OrgHandlerDeps): (request: Request) => Promise<Response> {
  return async (request) => {
    try {
      return await handleRequest(request, deps);
    } catch (error) {
      if (error instanceof OrgFailure) return errorResponse(error.code, error.message);
      return errorResponse("internal", "Unexpected server error.");
    }
  };
}

async function handleRequest(request: Request, deps: OrgHandlerDeps): Promise<Response> {
  const match = matchRoute(request.method, new URL(request.url).pathname);
  if (match.kind === "not-found") return errorResponse("not-found", "Not found.");
  if (match.kind === "method-not-allowed") {
    return errorResponse("invalid", "Method not allowed.", { status: 405, headers: { Allow: match.allow.join(", ") } });
  }
  const { route } = match;
  if (route.kind === "discovery") return contractResponse(orgDiscoverySchema, currentOrgDiscovery(deps.serverName, { webAdmin: deps.webAdmin !== null }));
  if (route.kind === "web-admin") {
    return deps.webAdmin === null ? errorResponse("not-found", "Not found.")
      : webAdminResponse(route.pathname, { ...deps.webAdmin, serverName: deps.serverName, billing: deps.billing !== null });
  }
  if (route.kind === "join-page") return joinPage(route, request, deps);
  if (route.kind === "approve-page") return approvePage(route, request, deps);
  if (route.kind === "thread-page") return threadPage(route, request, deps);

  // The only web page that may call this server is its own admin site; every other site is refused before anything else.
  const origin = request.headers.get("Origin");
  if (origin !== null && (deps.webAdmin === null || origin !== deps.publicOrigin)) {
    return errorResponse("forbidden", "Other websites cannot call this server.");
  }

  const token = extractBearerToken(request.headers.get("Authorization"));
  const actor = token === null ? null : await deps.verifier.verify(token);
  if (actor === null) return errorResponse("unauthenticated", "Sign in to Nora to use this server.");
  if (!(await deps.rateLimiter.allow(actor.userId))) return errorResponse("rate-limited", "Too many requests. Try again shortly.");

  return dispatch(route, request, actor, deps);
}

/** Browsers are welcome here: it is the page an invite link opens. Rate limited by address since nobody is signed in. */
async function joinPage(route: Extract<OrgRoute, { kind: "join-page" }>, request: Request, deps: OrgHandlerDeps): Promise<Response> {
  const address = request.headers.get("CF-Connecting-IP") ?? "unknown";
  if (!(await deps.rateLimiter.allow(`join:${address}`))) return errorResponse("rate-limited", "Too many requests. Try again shortly.");
  const page = { serverName: deps.serverName, downloadUrl: NORA_DOWNLOAD_URL };
  const orgId = orgIdSchema.safeParse(route.rawOrgId);
  const code = inviteCodeSchema.safeParse(route.rawCode);
  if (!orgId.success || !code.success) return joinPageResponse({ ...page, preview: { status: "invalid" }, appLink: "", browserPath: null });
  const preview = await deps.orgs(orgId.data).previewInvite(await sha256Hex(code.data));
  const appLink = buildInviteAppLink({ server: deps.publicOrigin, orgId: orgId.data, code: code.data });
  return joinPageResponse({ ...page, preview, appLink, browserPath: deps.webAdmin === null ? null : webAdminJoinPath(orgId.data, code.data) });
}

async function approvePage(route: Extract<OrgRoute, { kind: "approve-page" }>, request: Request, deps: OrgHandlerDeps): Promise<Response> {
  const address = request.headers.get("CF-Connecting-IP") ?? "unknown";
  if (!(await deps.rateLimiter.allow(`approve:${address}`))) return errorResponse("rate-limited", "Too many requests. Try again shortly.");
  const orgId = orgIdSchema.safeParse(route.rawOrgId);
  const approvalId = approvalIdSchema.safeParse(route.rawApprovalId);
  if (!orgId.success || !approvalId.success) {
    return approvePageResponse({ serverName: deps.serverName, downloadUrl: NORA_DOWNLOAD_URL, appLink: "", browserPath: null, valid: false });
  }
  const appLink = buildApprovalAppLink({ server: deps.publicOrigin, orgId: orgId.data, approvalId: approvalId.data });
  const browserPath = deps.webAdmin === null ? null : webAdminOrgPath(orgId.data, "approvals", approvalId.data);
  return approvePageResponse({ serverName: deps.serverName, downloadUrl: NORA_DOWNLOAD_URL, appLink, browserPath, valid: true });
}

async function threadPage(route: Extract<OrgRoute, { kind: "thread-page" }>, request: Request, deps: OrgHandlerDeps): Promise<Response> {
  const address = request.headers.get("CF-Connecting-IP") ?? "unknown";
  if (!(await deps.rateLimiter.allow(`thread:${address}`))) return errorResponse("rate-limited", "Too many requests. Try again shortly.");
  const orgId = orgIdSchema.safeParse(route.rawOrgId);
  const threadId = sharedThreadIdSchema.safeParse(route.rawThreadId);
  if (!orgId.success || !threadId.success) {
    return threadPageResponse({ serverName: deps.serverName, downloadUrl: NORA_DOWNLOAD_URL, appLink: "", valid: false });
  }
  const appLink = buildThreadAppLink({ server: deps.publicOrigin, orgId: orgId.data, threadId: threadId.data });
  return threadPageResponse({ serverName: deps.serverName, downloadUrl: NORA_DOWNLOAD_URL, appLink, valid: true });
}

async function dispatch(route: Exclude<OrgRoute, { kind: "discovery" | "join-page" | "approve-page" | "thread-page" | "web-admin" }>, request: Request, actor: Actor, deps: OrgHandlerDeps): Promise<Response> {
  const org = (raw: string) => pathId(raw, orgIdSchema, "Invalid organisation ID.");
  const call = (rawOrgId: string, operation: OrgOperation) => callOrg(deps, actor, org(rawOrgId), operation);
  /** Fails unless the caller is an owner, so it comes before every billing call. */
  const billedOrg = async (rawOrgId: string): Promise<BilledOrg> => billedOrgSchema.parse(await call(rawOrgId, { kind: "billed-org" }));

  switch (route.kind) {
    case "list-orgs":
      return contractResponse(listOrgsResponseSchema, { orgs: await deps.users(actor.userId).list() });
    case "create-org": {
      const body = await readJsonBody(request, createOrgRequestSchema);
      if (await deps.users(actor.userId).count() >= ORG_LIMITS.orgsPerUser) {
        throw new OrgFailure("quota", "You belong to the maximum number of organisations.");
      }
      const orgId = deps.ids.next("org");
      const summary = await callOrg(deps, actor, orgId, { kind: "create", orgId, name: body.name });
      return contractResponse(createOrgResponseSchema, { org: summary }, 201);
    }
    case "org-detail":
      return contractResponse(orgDetailSchema, await call(route.rawOrgId, { kind: "detail" }));
    case "rename-org": {
      const body = await readJsonBody(request, renameOrgRequestSchema);
      return contractResponse(renameOrgResponseSchema, { org: await call(route.rawOrgId, { kind: "rename", name: body.name }) });
    }
    case "delete-org":
      if (deps.billing !== null) await closeBilling(deps.billing, await billedOrg(route.rawOrgId));
      return contractResponse(deleteOrgResponseSchema, await call(route.rawOrgId, { kind: "delete" }));
    case "get-plus":
      return plusBillingResponse(requireBilling(deps.plus), deps.accountPlans, actor);
    case "open-plus-checkout":
      return plusCheckoutResponse(requireBilling(deps.plus), actor, deps.publicOrigin);
    case "open-plus-portal":
      return plusPortalResponse(requireBilling(deps.plus), actor, deps.publicOrigin);
    case "get-billing": {
      const billing = await loadBilling(requireBilling(deps.billing), await billedOrg(route.rawOrgId));
      // An owner coming back from paying lands here, so this is where a read-only organisation is released.
      await call(route.rawOrgId, { kind: "save-standing", readOnlyFrom: billing.readOnlyFrom });
      return contractResponse(orgBillingSchema, billing);
    }
    case "open-checkout":
      return billingCheckoutResponse(requireBilling(deps.billing), await billedOrg(route.rawOrgId), actor, deps.publicOrigin);
    case "open-billing-portal":
      return billingPortalResponse(requireBilling(deps.billing), await billedOrg(route.rawOrgId), deps.publicOrigin);
    case "update-member": {
      const userId = pathId(route.rawUserId, noraUserIdSchema, "Invalid user ID.");
      const body = await readJsonBody(request, updateMemberRequestSchema);
      const member = await call(route.rawOrgId, { kind: "update-member", userId, role: body.role });
      return contractResponse(updateMemberResponseSchema, { member });
    }
    case "remove-member": {
      const userId = pathId(route.rawUserId, noraUserIdSchema, "Invalid user ID.");
      await call(route.rawOrgId, { kind: "remove-member", userId });
      return contractResponse(removeMemberResponseSchema, { removed: true, userId });
    }
    case "list-invites":
      return contractResponse(listInvitesResponseSchema, { invites: await call(route.rawOrgId, { kind: "list-invites" }) });
    case "create-invite": {
      const input = await readJsonBody(request, createInviteRequestSchema);
      const code = deps.inviteCode();
      const invite = await call(route.rawOrgId, { kind: "create-invite", input, codeHash: await sha256Hex(code) });
      return contractResponse(createInviteResponseSchema, { invite, code }, 201);
    }
    case "revoke-invite": {
      const inviteId = pathId(route.rawInviteId, inviteIdSchema, "Invalid invite ID.");
      await call(route.rawOrgId, { kind: "revoke-invite", inviteId });
      return contractResponse(revokeInviteResponseSchema, { revoked: true, inviteId });
    }
    case "join": {
      const orgId = org(route.rawOrgId);
      const body = await readJsonBody(request, acceptInviteRequestSchema);
      const alreadyMember = (await deps.orgs(orgId).memberRole(actor.userId)) !== null;
      if (!alreadyMember && await deps.users(actor.userId).count() >= ORG_LIMITS.orgsPerUser) {
        throw new OrgFailure("quota", "You belong to the maximum number of organisations.");
      }
      const summary = await callOrg(deps, actor, orgId, { kind: "accept-invite", codeHash: await sha256Hex(body.code) });
      return contractResponse(acceptInviteResponseSchema, { org: summary });
    }
    case "preview-invite": {
      const body = await readJsonBody(request, acceptInviteRequestSchema);
      const preview = await deps.orgs(org(route.rawOrgId)).previewInvite(await sha256Hex(body.code));
      return contractResponse(previewInviteResponseSchema, { preview });
    }
    case "list-library":
      return contractResponse(listLibraryResponseSchema, { items: await call(route.rawOrgId, { kind: "list-library" }) });
    case "publish": {
      const { definition, ...rest } = await readJsonBody(request, publishLibraryItemRequestSchema);
      const body = canonicalJson(definition);
      if (new TextEncoder().encode(body).byteLength > ORG_LIMITS.libraryDefinitionMaxBytes) {
        throw new OrgFailure("invalid", "This definition is too large to publish.");
      }
      const published = await call(route.rawOrgId, { kind: "publish", input: { ...rest, body, contentHash: await sha256Hex(body) } });
      return contractResponse(publishLibraryItemResponseSchema, published, 201);
    }
    case "library-item": {
      const itemId = pathId(route.rawItemId, libraryItemIdSchema, "Invalid library item ID.");
      return contractResponse(libraryItemResponseSchema, await call(route.rawOrgId, { kind: "get-library-item", itemId }));
    }
    case "remove-library-item": {
      const itemId = pathId(route.rawItemId, libraryItemIdSchema, "Invalid library item ID.");
      await call(route.rawOrgId, { kind: "remove-library-item", itemId });
      return contractResponse(removeLibraryItemResponseSchema, { removed: true, itemId });
    }
    case "library-version": {
      const itemId = pathId(route.rawItemId, libraryItemIdSchema, "Invalid library item ID.");
      const version = pathId(route.rawVersion, z.coerce.number().int().positive(), "Invalid version.");
      const value = versionBodyValueSchema.parse(await call(route.rawOrgId, { kind: "get-library-version", itemId, version }));
      const definition = libraryDefinitionSchema.parse(JSON.parse(value.body));
      return contractResponse(libraryVersionBodyResponseSchema, { item: value.item, version: value.version, definition });
    }
    case "record-install": {
      const itemId = pathId(route.rawItemId, libraryItemIdSchema, "Invalid library item ID.");
      const body = await readJsonBody(request, recordInstallRequestSchema);
      const item = await call(route.rawOrgId, { kind: "record-install", itemId, version: body.version });
      return contractResponse(recordInstallResponseSchema, { item });
    }
    case "list-approvals": {
      const scope = approvalListScopeSchema.catch("for-me").parse(new URL(request.url).searchParams.get("scope") ?? "for-me");
      return contractResponse(listApprovalsResponseSchema, { approvals: await call(route.rawOrgId, { kind: "list-approvals", scope }) });
    }
    case "create-approval": {
      const input = await readJsonBody(request, createApprovalRequestSchema);
      return contractResponse(approvalEnvelopeSchema, { approval: await call(route.rawOrgId, { kind: "create-approval", input }) }, 201);
    }
    case "get-approval": {
      const approvalId = pathId(route.rawApprovalId, approvalIdSchema, "Invalid approval ID.");
      return contractResponse(approvalEnvelopeSchema, { approval: await call(route.rawOrgId, { kind: "get-approval", approvalId }) });
    }
    case "respond-approval": {
      const approvalId = pathId(route.rawApprovalId, approvalIdSchema, "Invalid approval ID.");
      const input = await readJsonBody(request, respondApprovalRequestSchema);
      const approval = await call(route.rawOrgId, { kind: "respond-approval", approvalId, input });
      return contractResponse(approvalEnvelopeSchema, { approval });
    }
    case "cancel-approval": {
      const approvalId = pathId(route.rawApprovalId, approvalIdSchema, "Invalid approval ID.");
      return contractResponse(approvalEnvelopeSchema, { approval: await call(route.rawOrgId, { kind: "cancel-approval", approvalId }) });
    }
    case "get-policy":
      return contractResponse(orgPolicyEnvelopeSchema, { policy: await call(route.rawOrgId, { kind: "get-policy" }) });
    case "update-policy": {
      const input = await readJsonBody(request, updateOrgPolicyRequestSchema);
      return contractResponse(orgPolicyEnvelopeSchema, { policy: await call(route.rawOrgId, { kind: "update-policy", input }) });
    }
    case "list-activity": {
      const { before, limit, ...filter } = readQuery(request, listActivityQuerySchema, "Choose a valid activity filter.");
      return contractResponse(listActivityResponseSchema, await call(route.rawOrgId, { kind: "list-activity", before: before ?? null, limit, filter }));
    }
    case "ingest-usage": {
      const input = await readJsonBody(request, ingestUsageRequestSchema);
      return contractResponse(ingestUsageResponseSchema, await call(route.rawOrgId, { kind: "ingest-usage", input }));
    }
    case "usage-summary": {
      const query = readQuery(request, usageSummaryQuerySchema, "Choose a valid date range.");
      return contractResponse(usageSummarySchema, await call(route.rawOrgId, { kind: "usage-summary", query }));
    }
    case "list-threads":
      return contractResponse(listSharedThreadsResponseSchema, await call(route.rawOrgId, { kind: "list-threads" }));
    case "create-thread": {
      const input = await readJsonBody(request, createSharedThreadRequestSchema);
      return contractResponse(sharedThreadDetailResponseSchema, await call(route.rawOrgId, { kind: "create-thread", input }), 201);
    }
    case "get-thread": {
      const threadId = pathId(route.rawThreadId, sharedThreadIdSchema, "Invalid shared thread ID.");
      const rawAfter = new URL(request.url).searchParams.get("afterSeq");
      const afterSeq = rawAfter !== null ? z.coerce.number().int().nonnegative().catch(0).parse(rawAfter) : undefined;
      return contractResponse(sharedThreadDetailResponseSchema, await call(route.rawOrgId, {
        kind: "get-thread",
        threadId,
        ...(afterSeq !== undefined ? { afterSeq } : {})
      }));
    }
    case "post-thread-messages": {
      const threadId = pathId(route.rawThreadId, sharedThreadIdSchema, "Invalid shared thread ID.");
      const input = await readJsonBody(request, postSharedThreadMessagesRequestSchema);
      return contractResponse(postSharedThreadMessagesResponseSchema, await call(route.rawOrgId, { kind: "post-thread-messages", threadId, input }));
    }
    case "add-thread-participants": {
      const threadId = pathId(route.rawThreadId, sharedThreadIdSchema, "Invalid shared thread ID.");
      const input = await readJsonBody(request, addSharedThreadParticipantsRequestSchema);
      return contractResponse(sharedThreadParticipantsResponseSchema, await call(route.rawOrgId, { kind: "add-thread-participants", threadId, input }));
    }
    case "remove-thread-participant": {
      const threadId = pathId(route.rawThreadId, sharedThreadIdSchema, "Invalid shared thread ID.");
      const userId = pathId(route.rawUserId, noraUserIdSchema, "Invalid user ID.");
      return contractResponse(sharedThreadParticipantsResponseSchema, await call(route.rawOrgId, { kind: "remove-thread-participant", threadId, userId }));
    }
    case "mark-thread-read": {
      const threadId = pathId(route.rawThreadId, sharedThreadIdSchema, "Invalid shared thread ID.");
      const input = await readJsonBody(request, markSharedThreadReadRequestSchema);
      return contractResponse(markSharedThreadReadResponseSchema, await call(route.rawOrgId, { kind: "mark-thread-read", threadId, lastReadSeq: input.lastReadSeq }));
    }
    case "delete-thread": {
      const threadId = pathId(route.rawThreadId, sharedThreadIdSchema, "Invalid shared thread ID.");
      return contractResponse(deleteSharedThreadResponseSchema, await call(route.rawOrgId, { kind: "delete-thread", threadId }));
    }
    case "events": {
      if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") throw new OrgFailure("invalid", "Expected a WebSocket upgrade.");
      const orgId = org(route.rawOrgId);
      const hub = deps.orgs(orgId);
      if ((await hub.memberRole(actor.userId)) === null) throw new OrgFailure("not-found", "Organisation not found.");
      return hub.connect(request, actor.userId);
    }
  }
}

/**
 * Runs one operation on one org and keeps the members' org lists in step. A `not-found` on an org the caller still
 * lists means they were removed while away, so the stale entry is pruned.
 */
async function callOrg(deps: OrgHandlerDeps, actor: Actor, orgId: string, operation: OrgOperation): Promise<unknown> {
  const result = await deps.orgs(orgId).call(actor, operation);
  if (!result.ok) {
    if (result.code === "not-found" && operation.kind === "detail") {
      await deps.users(actor.userId).apply([{ kind: "remove", userId: actor.userId, orgId }]);
    }
    throw new OrgFailure(result.code, result.message);
  }
  await applyIndexUpdates(deps, result.indexUpdates);
  if (result.webhookDispatches?.length && deps.dispatchWebhook) {
    const dispatch = deps.dispatchWebhook;
    const tasks = Promise.all(result.webhookDispatches.map((notification) => dispatch(notification, deps.publicOrigin)));
    if (deps.waitUntil) deps.waitUntil(tasks);
    else void tasks.catch(() => undefined);
  }
  return result.value;
}

async function applyIndexUpdates(deps: OrgHandlerDeps, updates: readonly MembershipIndexUpdate[]): Promise<void> {
  const byUser = new Map<string, MembershipIndexUpdate[]>();
  for (const update of updates) byUser.set(update.userId, [...(byUser.get(update.userId) ?? []), update]);
  await Promise.all([...byUser].map(([userId, userUpdates]) => deps.users(userId).apply(userUpdates)));
}
