import { orgActionHttp, orgActionSchema, orgEventsPath } from "@shared/org-server/actions";
import type { OrgAction, OrgActionKind } from "@shared/types/org-server/actions.types";
import { describe, expect, it } from "vitest";
import { matchRoute } from "../src/router";
import { ORG_ID } from "./fakes/coreHarness";
import { usageRecord } from "./fakes/usageRecords";

const ITEM = "lib_bbbbbbbbbbbbbbbbbbbb";
const APPROVAL = "apr_cccccccccccccccccccc";
const INVITE = "inv_dddddddddddddddddddd";
const THREAD = "thr_eeeeeeeeeeeeeeeeeeee";
const CODE = "e".repeat(32);

/** One action of every kind (a missing kind fails the typecheck), with the server route it must reach. */
const SAMPLES: { readonly [K in OrgActionKind]: readonly [Extract<OrgAction, { kind: K }>, string] } = {
  "list-orgs": [{ kind: "list-orgs" }, "list-orgs"],
  "create-org": [{ kind: "create-org", input: { name: "Acme" } }, "create-org"],
  "org-detail": [{ kind: "org-detail", orgId: ORG_ID }, "org-detail"],
  "rename-org": [{ kind: "rename-org", orgId: ORG_ID, input: { name: "Acme" } }, "rename-org"],
  "delete-org": [{ kind: "delete-org", orgId: ORG_ID }, "delete-org"],
  "get-plus": [{ kind: "get-plus" }, "get-plus"],
  "open-plus-checkout": [{ kind: "open-plus-checkout" }, "open-plus-checkout"],
  "open-plus-portal": [{ kind: "open-plus-portal" }, "open-plus-portal"],
  "get-billing": [{ kind: "get-billing", orgId: ORG_ID }, "get-billing"],
  "open-checkout": [{ kind: "open-checkout", orgId: ORG_ID }, "open-checkout"],
  "open-billing-portal": [{ kind: "open-billing-portal", orgId: ORG_ID }, "open-billing-portal"],
  "update-member": [{ kind: "update-member", orgId: ORG_ID, userId: "user_bob", input: { role: "admin" } }, "update-member"],
  "remove-member": [{ kind: "remove-member", orgId: ORG_ID, userId: "user_bob" }, "remove-member"],
  "list-invites": [{ kind: "list-invites", orgId: ORG_ID }, "list-invites"],
  "create-invite": [{ kind: "create-invite", orgId: ORG_ID, input: { role: "member", email: "bob@acme.com", emailDomain: null, expiresInHours: 24, maxUses: 1 } }, "create-invite"],
  "revoke-invite": [{ kind: "revoke-invite", orgId: ORG_ID, inviteId: INVITE }, "revoke-invite"],
  "accept-invite": [{ kind: "accept-invite", orgId: ORG_ID, code: CODE }, "join"],
  "preview-invite": [{ kind: "preview-invite", orgId: ORG_ID, code: CODE }, "preview-invite"],
  "list-library": [{ kind: "list-library", orgId: ORG_ID }, "list-library"],
  "library-item": [{ kind: "library-item", orgId: ORG_ID, itemId: ITEM }, "library-item"],
  "library-version": [{ kind: "library-version", orgId: ORG_ID, itemId: ITEM, version: 3 }, "library-version"],
  publish: [{ kind: "publish", orgId: ORG_ID, input: { kind: "bot", name: "Triage", description: "", requirements: { connectors: [] }, definition: {} } }, "publish"],
  "record-install": [{ kind: "record-install", orgId: ORG_ID, itemId: ITEM, input: { version: 1 } }, "record-install"],
  "remove-library-item": [{ kind: "remove-library-item", orgId: ORG_ID, itemId: ITEM }, "remove-library-item"],
  "list-approvals": [{ kind: "list-approvals", orgId: ORG_ID, scope: "mine" }, "list-approvals"],
  "create-approval": [{ kind: "create-approval", orgId: ORG_ID, input: { title: "Send it?", message: "", approver: { kind: "role", role: "admin" },
    source: { kind: "workflow", workflowName: "Invoices", runId: "run_1", stageId: "review" }, expiresInHours: 24 } }, "create-approval"],
  "get-approval": [{ kind: "get-approval", orgId: ORG_ID, approvalId: APPROVAL }, "get-approval"],
  "respond-approval": [{ kind: "respond-approval", orgId: ORG_ID, approvalId: APPROVAL, input: { decision: "approved", comment: "" } }, "respond-approval"],
  "cancel-approval": [{ kind: "cancel-approval", orgId: ORG_ID, approvalId: APPROVAL }, "cancel-approval"],
  "get-policy": [{ kind: "get-policy", orgId: ORG_ID }, "get-policy"],
  "update-policy": [{ kind: "update-policy", orgId: ORG_ID, input: { rules: [], approvalWebhook: null } }, "update-policy"],
  "list-activity": [{ kind: "list-activity", orgId: ORG_ID, before: 40, limit: 20 }, "list-activity"],
  "ingest-usage": [{ kind: "ingest-usage", orgId: ORG_ID, input: { records: [usageRecord("turn_0001", "2026-12-01T08:00:00.000Z")] } }, "ingest-usage"],
  "usage-summary": [{ kind: "usage-summary", orgId: ORG_ID, query: { from: "2026-11-01", to: "2026-11-30" } }, "usage-summary"],
  "list-threads": [{ kind: "list-threads", orgId: ORG_ID }, "list-threads"],
  "create-thread": [{
    kind: "create-thread",
    orgId: ORG_ID,
    input: { title: "Webhook question", participantUserIds: ["user_bob"], initialMessages: [] }
  }, "create-thread"],
  "get-thread": [{ kind: "get-thread", orgId: ORG_ID, threadId: THREAD, afterSeq: 2 }, "get-thread"],
  "post-thread-messages": [{
    kind: "post-thread-messages",
    orgId: ORG_ID,
    threadId: THREAD,
    input: { messages: [{ clientMsgId: "msg_0001", authorKind: "user", body: "Keep v1!", mentions: [] }] }
  }, "post-thread-messages"],
  "add-thread-participants": [{ kind: "add-thread-participants", orgId: ORG_ID, threadId: THREAD, input: { userIds: ["user_bob"] } }, "add-thread-participants"],
  "remove-thread-participant": [{ kind: "remove-thread-participant", orgId: ORG_ID, threadId: THREAD, userId: "user_bob" }, "remove-thread-participant"],
  "mark-thread-read": [{ kind: "mark-thread-read", orgId: ORG_ID, threadId: THREAD, input: { lastReadSeq: 2 } }, "mark-thread-read"],
  "delete-thread": [{ kind: "delete-thread", orgId: ORG_ID, threadId: THREAD }, "delete-thread"]
};

describe("desktop org actions", () => {
  it.each(Object.values(SAMPLES))("%o reaches the %s route", (action, route) => {
    expect(orgActionSchema.parse(action)).toEqual(action);
    const request = orgActionHttp(action);
    const url = new URL(request.path, "https://nora.acme.com");
    const match = matchRoute(request.method, url.pathname);
    expect(match.kind === "matched" ? match.route.kind : match.kind).toBe(route);
  });

  it("sends list query parameters the server reads", () => {
    expect(orgActionHttp(SAMPLES["list-activity"][0]).path).toBe(`/v1/orgs/${ORG_ID}/activity?limit=20&before=40`);
    expect(orgActionHttp({ kind: "list-activity", orgId: ORG_ID, before: null, limit: 50 }).path).toBe(`/v1/orgs/${ORG_ID}/activity?limit=50`);
    expect(orgActionHttp({ kind: "list-activity", orgId: ORG_ID, before: null, limit: 50, filter: { category: "member", memberId: "user_bob" } }).path)
      .toBe(`/v1/orgs/${ORG_ID}/activity?limit=50&category=member&memberId=user_bob`);
    expect(orgActionHttp(SAMPLES["list-approvals"][0]).path).toBe(`/v1/orgs/${ORG_ID}/approvals?scope=mine`);
    expect(orgActionHttp(SAMPLES["usage-summary"][0]).path).toBe(`/v1/orgs/${ORG_ID}/usage/summary?from=2026-11-01&to=2026-11-30`);
  });

  it("builds the events socket path", () => {
    const match = matchRoute("GET", orgEventsPath(ORG_ID));
    expect(match.kind === "matched" ? match.route.kind : match.kind).toBe("events");
  });
});
