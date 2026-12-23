import { listActivityResponseSchema } from "@shared/org-server/activity";
import { approvalSchema } from "@shared/org-server/approvals";
import { libraryItemSchema, publishLibraryItemResponseSchema } from "@shared/org-server/library";
import { inviteSchema, orgDetailSchema, orgSummarySchema } from "@shared/org-server/organizations";
import { orgPolicyConfigSchema } from "@shared/org-server/policies";
import { z } from "zod";
import { describe, expect, it } from "vitest";
import { ADA, BOB, createCoreHarness, CY, EVE, ORG_ID, orgWith } from "./fakes/coreHarness";
import type { CoreHarness } from "./types/coreHarness.types";
import type { OrgOperation } from "../src/types/operations.types";
import type { Actor } from "../src/types/core.types";
import type { ActivityFilter } from "@shared/types/org-server/activity.types";
import type { Approver } from "@shared/types/org-server/approvals.types";
import type { UpdateOrgPolicyRequest } from "@shared/types/org-server/policies.types";

function detail(h: CoreHarness, actor: Actor = ADA) {
  return orgDetailSchema.parse(h.ok(actor, { kind: "detail" }));
}

function failure(h: CoreHarness, actor: Actor, operation: OrgOperation): string {
  const result = h.call(actor, operation);
  return result.ok ? "ok" : result.code;
}

const publishOp = (itemId?: string): OrgOperation => ({
  kind: "publish",
  input: {
    ...(itemId === undefined ? {} : { itemId }),
    kind: "bot", name: "Weekly pipeline", description: "", requirements: { connectors: ["hubspot"] },
    body: "{\"name\":\"Pipeline bot\"}", contentHash: "a".repeat(64)
  }
});

describe("organisations and members", () => {
  it("makes the creator the owner and records it", () => {
    const h = createCoreHarness();
    const outcome = h.core.execute(ADA, { kind: "create", orgId: ORG_ID, name: "Acme" });
    expect(outcome.result.ok && orgSummarySchema.parse(outcome.result.value).role).toBe("owner");
    expect(outcome.effects.indexUpdates).toEqual([expect.objectContaining({ kind: "upsert", userId: ADA.userId, orgId: ORG_ID })]);
    const org = detail(h);
    expect(org.you.permissions).toContain("org.manage");
    expect(org.members.map((member) => member.userId)).toEqual([ADA.userId]);
    expect(failure(h, ADA, { kind: "create", orgId: ORG_ID, name: "Again" })).toBe("conflict");
  });

  it("hides the org from non-members", () => {
    const h = createCoreHarness();
    orgWith(h);
    expect(failure(h, BOB, { kind: "detail" })).toBe("not-found");
    expect(failure(h, BOB, { kind: "list-activity", before: null, limit: 10 })).toBe("not-found");
  });

  it("joins through an invite once, and accepting again does not use it up", () => {
    const h = createCoreHarness();
    orgWith(h);
    const invite = inviteSchema.parse(h.ok(ADA, { kind: "create-invite", codeHash: "h1",
      input: { role: "builder", email: null, emailDomain: null, expiresInHours: 24, maxUses: 1 } }));
    h.ok(BOB, { kind: "accept-invite", codeHash: "h1" });
    h.ok(BOB, { kind: "accept-invite", codeHash: "h1" });
    expect(failure(h, CY, { kind: "accept-invite", codeHash: "h1" })).toBe("forbidden");
    expect(detail(h).members.find((member) => member.userId === BOB.userId)?.role).toBe("builder");
    expect(z.array(inviteSchema).parse(h.ok(ADA, { kind: "list-invites" }))[0]).toMatchObject({ id: invite.id, uses: 1 });
  });

  it("rejects expired, revoked, unknown and wrong-domain invites", () => {
    const h = createCoreHarness();
    orgWith(h);
    const input = { role: "member" as const, email: null, emailDomain: "acme.com", expiresInHours: 1, maxUses: 10 };
    const invite = inviteSchema.parse(h.ok(ADA, { kind: "create-invite", codeHash: "domain", input }));
    expect(failure(h, CY, { kind: "accept-invite", codeHash: "domain" })).toBe("forbidden");
    expect(failure(h, EVE, { kind: "accept-invite", codeHash: "domain" })).toBe("forbidden");
    expect(failure(h, BOB, { kind: "accept-invite", codeHash: "missing" })).toBe("not-found");
    h.ok(ADA, { kind: "revoke-invite", inviteId: invite.id });
    expect(failure(h, BOB, { kind: "accept-invite", codeHash: "domain" })).toBe("forbidden");
    h.ok(ADA, { kind: "create-invite", codeHash: "later", input });
    h.advance(2 * 3_600_000);
    expect(failure(h, BOB, { kind: "accept-invite", codeHash: "later" })).toBe("forbidden");
  });

  it("locks email-specific invites to that verified address and requires an email for admin invites", () => {
    const h = createCoreHarness();
    orgWith(h);
    expect(failure(h, ADA, { kind: "create-invite", codeHash: "admin-open",
      input: { role: "admin", email: null, emailDomain: null, expiresInHours: 24, maxUses: 1 } })).toBe("invalid");
    expect(failure(h, ADA, { kind: "create-invite", codeHash: "admin-domain",
      input: { role: "admin", email: null, emailDomain: "acme.com", expiresInHours: 24, maxUses: 1 } })).toBe("invalid");
    expect(failure(h, ADA, { kind: "create-invite", codeHash: "multi-email",
      input: { role: "member", email: "bob@acme.com", emailDomain: null, expiresInHours: 24, maxUses: 2 } })).toBe("invalid");
    expect(failure(h, ADA, { kind: "create-invite", codeHash: "both",
      input: { role: "member", email: "bob@acme.com", emailDomain: "acme.com", expiresInHours: 24, maxUses: 1 } })).toBe("invalid");

    const invite = inviteSchema.parse(h.ok(ADA, { kind: "create-invite", codeHash: "bob-admin",
      input: { role: "admin", email: "bob@acme.com", emailDomain: null, expiresInHours: 24, maxUses: 1 } }));
    expect(invite.email).toBe("bob@acme.com");

    // Different email and unverified matching email are both rejected without leaking the target email.
    const wrongEmail = h.call(CY, { kind: "accept-invite", codeHash: "bob-admin" });
    expect(wrongEmail.ok).toBe(false);
    if (!wrongEmail.ok) {
      expect(wrongEmail.code).toBe("forbidden");
      expect(wrongEmail.message).not.toContain("bob@acme.com");
    }
    const unverifiedBob = { ...BOB, userId: "user_bob_unverified", emailVerified: false };
    expect(failure(h, unverifiedBob, { kind: "accept-invite", codeHash: "bob-admin" })).toBe("forbidden");

    // Matching verified email joins as admin and uses up the single-use invite.
    h.ok(BOB, { kind: "accept-invite", codeHash: "bob-admin" });
    expect(detail(h).members.find((member) => member.userId === BOB.userId)?.role).toBe("admin");
    expect(failure(h, CY, { kind: "accept-invite", codeHash: "bob-admin" })).toBe("forbidden");
  });

  it("enforces role rules and keeps at least one owner", () => {
    const h = createCoreHarness();
    orgWith(h, [[BOB, "admin"], [CY, "member"]]);
    expect(failure(h, CY, { kind: "create-invite", codeHash: "x", input: { role: "member", email: null, emailDomain: null, expiresInHours: 1, maxUses: 1 } }))
      .toBe("forbidden");
    expect(failure(h, BOB, { kind: "update-member", userId: ADA.userId, role: "member" })).toBe("forbidden");
    expect(failure(h, BOB, { kind: "update-member", userId: CY.userId, role: "owner" })).toBe("forbidden");
    h.ok(BOB, { kind: "update-member", userId: CY.userId, role: "builder" });
    expect(failure(h, ADA, { kind: "remove-member", userId: ADA.userId })).toBe("conflict");
    expect(failure(h, ADA, { kind: "update-member", userId: ADA.userId, role: "admin" })).toBe("conflict");
  });

  it("removes members, closes their connections and drops them from their org list", () => {
    const h = createCoreHarness();
    orgWith(h, [[BOB, "member"]]);
    const outcome = h.core.execute(ADA, { kind: "remove-member", userId: BOB.userId });
    expect(outcome.effects.removedUserIds).toEqual([BOB.userId]);
    expect(outcome.effects.indexUpdates).toEqual([{ kind: "remove", userId: BOB.userId, orgId: ORG_ID }]);
    expect(failure(h, BOB, { kind: "detail" })).toBe("not-found");
  });
});

describe("library", () => {
  it("lets builders publish and every member install", () => {
    const h = createCoreHarness();
    orgWith(h, [[BOB, "builder"], [CY, "member"]]);
    expect(failure(h, CY, publishOp())).toBe("forbidden");
    const published = publishLibraryItemResponseSchema.parse(h.ok(BOB, publishOp()));
    expect(published.version.version).toBe(1);
    const installed = libraryItemSchema.parse(h.ok(CY, { kind: "record-install", itemId: published.item.id, version: 1 }));
    expect(installed).toMatchObject({ installedVersion: 1, installCount: 1 });
    const body = z.object({ body: z.string() }).parse(h.ok(CY, { kind: "get-library-version", itemId: published.item.id, version: 1 }));
    expect(JSON.parse(body.body)).toEqual({ name: "Pipeline bot" });
  });

  it("allows new versions only from the publisher or an admin", () => {
    const h = createCoreHarness();
    orgWith(h, [[BOB, "builder"], [CY, "builder"]]);
    const { item } = publishLibraryItemResponseSchema.parse(h.ok(BOB, publishOp()));
    expect(failure(h, CY, publishOp(item.id))).toBe("forbidden");
    expect(publishLibraryItemResponseSchema.parse(h.ok(ADA, publishOp(item.id))).version.version).toBe(2);
    expect(failure(h, CY, { kind: "remove-library-item", itemId: item.id })).toBe("forbidden");
    h.ok(BOB, { kind: "remove-library-item", itemId: item.id });
    expect(z.array(libraryItemSchema).parse(h.ok(CY, { kind: "list-library" }))).toEqual([]);
  });
});

describe("approvals", () => {
  const request = (approver: Approver): OrgOperation => ({
    kind: "create-approval",
    input: { title: "Send the quote", message: "Approve sending the Acme quote", approver, expiresInHours: 2,
      source: { kind: "workflow", workflowName: "Quotes", runId: "run-1", stageId: "approve" } }
  });

  it("lets only the named approver answer, and the first answer wins", () => {
    const h = createCoreHarness();
    orgWith(h, [[BOB, "member"], [CY, "admin"]]);
    const approval = approvalSchema.parse(h.ok(ADA, request({ kind: "user", userId: BOB.userId })));
    expect(failure(h, CY, { kind: "respond-approval", approvalId: approval.id, input: { decision: "approved", comment: "" } })).toBe("forbidden");
    expect(z.array(approvalSchema).parse(h.ok(BOB, { kind: "list-approvals", scope: "for-me" }))).toHaveLength(1);
    const answered = approvalSchema.parse(h.ok(BOB, { kind: "respond-approval", approvalId: approval.id, input: { decision: "approved", comment: "Go" } }));
    expect(answered).toMatchObject({ status: "approved", response: { respondedBy: BOB.userId, comment: "Go" } });
    expect(failure(h, BOB, { kind: "respond-approval", approvalId: approval.id, input: { decision: "rejected", comment: "" } })).toBe("conflict");
  });

  it("routes role approvals to that role or more senior members", () => {
    const h = createCoreHarness();
    orgWith(h, [[BOB, "member"], [CY, "admin"]]);
    const approval = approvalSchema.parse(h.ok(BOB, request({ kind: "role", role: "admin" })));
    expect(z.array(approvalSchema).parse(h.ok(BOB, { kind: "list-approvals", scope: "for-me" }))).toEqual([]);
    expect(z.array(approvalSchema).parse(h.ok(ADA, { kind: "list-approvals", scope: "for-me" }))).toHaveLength(1);
    h.ok(CY, { kind: "respond-approval", approvalId: approval.id, input: { decision: "rejected", comment: "" } });
  });

  it("expires unanswered approvals and lets only the requester cancel", () => {
    const h = createCoreHarness();
    orgWith(h, [[BOB, "member"]]);
    const first = approvalSchema.parse(h.ok(ADA, request({ kind: "user", userId: BOB.userId })));
    const second = approvalSchema.parse(h.ok(ADA, request({ kind: "user", userId: BOB.userId })));
    expect(failure(h, BOB, { kind: "cancel-approval", approvalId: second.id })).toBe("forbidden");
    h.ok(ADA, { kind: "cancel-approval", approvalId: second.id });
    expect(h.core.nextExpiry()?.toISOString()).toBe(first.expiresAt);
    h.advance(3 * 3_600_000);
    const effects = h.core.expireDue();
    expect(effects.events.some((event) => event.type === "approval" && event.approval.status === "expired")).toBe(true);
    expect(h.core.nextExpiry()).toBeNull();
  });
});

describe("activity", () => {
  it("pages newest first", () => {
    const h = createCoreHarness();
    orgWith(h, [[BOB, "member"], [CY, "member"]]);
    const first = listActivityResponseSchema.parse(h.ok(ADA, { kind: "list-activity", before: null, limit: 2 }));
    expect(first.events.map((event) => event.payload.kind)).toEqual(["member.joined", "invite.created"]);
    expect(first.nextBefore).not.toBeNull();
    const rest = listActivityResponseSchema.parse(h.ok(ADA, { kind: "list-activity", before: first.nextBefore, limit: 50 }));
    expect(rest.events.at(-1)?.payload.kind).toBe("org.created");
    expect(rest.nextBefore).toBeNull();
  });

  it("filters by kind of event and by person, and still pages", () => {
    const h = createCoreHarness();
    orgWith(h, [[BOB, "member"], [CY, "member"]]);
    h.ok(ADA, { kind: "remove-member", userId: BOB.userId });
    const list = (before: number | null, limit: number, filter: ActivityFilter) =>
      listActivityResponseSchema.parse(h.ok(ADA, { kind: "list-activity", before, limit, filter }));
    const kinds = (filter: ActivityFilter) => list(null, 50, filter).events.map((event) => event.payload.kind);
    expect(kinds({ category: "org" })).toEqual(["org.created"]);
    expect(kinds({ memberId: BOB.userId })).toEqual(["member.removed", "member.joined"]);
    expect(kinds({ category: "invite", memberId: BOB.userId })).toEqual([]);
    const first = list(null, 1, { memberId: BOB.userId });
    expect(list(first.nextBefore, 1, { memberId: BOB.userId })).toMatchObject({ events: [{ payload: { kind: "member.joined" } }], nextBefore: null });
  });
});

describe("policy", () => {
  const policy = (h: CoreHarness, actor: Actor) => orgPolicyConfigSchema.parse(h.ok(actor, { kind: "get-policy" }));
  const update = (h: CoreHarness, actor: Actor, input: UpdateOrgPolicyRequest) =>
    orgPolicyConfigSchema.parse(h.ok(actor, { kind: "update-policy", input }));

  it("keeps usage anonymous by default and preserves the member view when an update leaves it out", () => {
    const h = createCoreHarness();
    orgWith(h, [[BOB, "member"]]);
    expect(policy(h, ADA)).toEqual({ rules: [], approvalWebhook: null, usageMemberView: "anonymous", updatedAt: null });
    // The first write creates the row; leaving the field out still reads as the default.
    expect(update(h, ADA, { rules: [], approvalWebhook: null }).usageMemberView).toBe("anonymous");
    expect(update(h, ADA, { rules: [], approvalWebhook: null, usageMemberView: "named" }).usageMemberView).toBe("named");
    expect(update(h, ADA, { rules: [], approvalWebhook: null }).usageMemberView).toBe("named");
    // Every member can see the choice, but only policy managers can change it.
    expect(policy(h, BOB).usageMemberView).toBe("named");
    expect(failure(h, BOB, { kind: "update-policy", input: { rules: [], approvalWebhook: null, usageMemberView: "anonymous" } })).toBe("forbidden");
    expect(policy(h, ADA).usageMemberView).toBe("named");
    const activity = listActivityResponseSchema.parse(h.ok(ADA, { kind: "list-activity", before: null, limit: 3 }));
    expect(activity.events.map((event) => event.payload.kind)).toEqual(["policy.updated", "policy.updated", "policy.updated"]);
  });

  it("stores a member view on the first write", () => {
    const h = createCoreHarness();
    orgWith(h);
    update(h, ADA, { rules: [], approvalWebhook: null, usageMemberView: "named" });
    expect(policy(h, ADA).usageMemberView).toBe("named");
  });
});
