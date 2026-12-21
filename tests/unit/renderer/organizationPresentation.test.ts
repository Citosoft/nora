import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mergeActivityEvents, presentActivityEvent } from "@/components/app/logic/organizations/activityPresentation";
import { flattenOrganizations, organizationInitials, resolveSelectedOrg, roleDescription } from "@/components/app/logic/organizations/orgSelection";
import type { ActivityEvent, ActivityPayload } from "@shared/types/org-server/activity.types";
import type { OrganizationView } from "@shared/types/org-server/gateway.types";
import type { OrgMember } from "@shared/types/org-server/organizations.types";

const members: OrgMember[] = [
  { userId: "user_owner1", email: "dan@acme.com", name: "Daniel", role: "owner", joinedAt: "2026-12-01T00:00:00.000Z" },
  { userId: "user_member1", email: "alex@acme.com", name: null, role: "member", joinedAt: "2026-12-02T00:00:00.000Z" }
];

const at = "2026-12-11T12:00:00.000Z";

describe("organization activity presentation", () => {
  it("formats every activity payload kind with resolved member names", () => {
    const samples: { actorId: string | null; payload: ActivityPayload; expected: string }[] = [
      { actorId: "user_owner1", payload: { kind: "org.created", name: "Acme" }, expected: "Daniel created Acme" },
      { actorId: "user_owner1", payload: { kind: "org.renamed", name: "Acme Labs" }, expected: "Daniel renamed the organisation to Acme Labs" },
      { actorId: "user_member1", payload: { kind: "member.joined", userId: "user_member1", role: "member" }, expected: "alex@acme.com joined as Member" },
      { actorId: "user_owner1", payload: { kind: "member.role-changed", userId: "user_member1", role: "builder" }, expected: "Daniel changed alex@acme.com's role to Builder" },
      { actorId: "user_owner1", payload: { kind: "member.removed", userId: "user_member1" }, expected: "Daniel removed alex@acme.com" },
      { actorId: "user_member1", payload: { kind: "member.left", userId: "user_member1" }, expected: "alex@acme.com left the organisation" },
      { actorId: "user_owner1", payload: { kind: "invite.created", inviteId: "inv_1234567890123456", role: "builder" }, expected: "Daniel created a Builder invite" },
      { actorId: "user_owner1", payload: { kind: "invite.revoked", inviteId: "inv_1234567890123456" }, expected: "Daniel revoked an invite" },
      { actorId: "user_owner1", payload: { kind: "library.published", itemId: "lib_1234567890123456", itemKind: "bot", name: "Triage", version: 2 }, expected: 'Daniel published bot "Triage"' },
      { actorId: "user_member1", payload: { kind: "library.installed", itemId: "lib_1234567890123456", itemKind: "workflow", name: "Ship", version: 1 }, expected: 'alex@acme.com installed workflow "Ship"' },
      { actorId: "user_owner1", payload: { kind: "library.removed", itemId: "lib_1234567890123456", itemKind: "app", name: "Board" }, expected: 'Daniel removed app "Board" from the library' },
      { actorId: "user_member1", payload: { kind: "approval.requested", approvalId: "apr_1234567890123456", title: "Deploy" }, expected: "alex@acme.com requested approval: Deploy" },
      { actorId: "user_owner1", payload: { kind: "approval.responded", approvalId: "apr_1234567890123456", title: "Deploy", decision: "approved" }, expected: 'Daniel approved "Deploy"' },
      { actorId: null, payload: { kind: "approval.expired", approvalId: "apr_1234567890123456", title: "Deploy" }, expected: 'Approval "Deploy" expired' },
      { actorId: "user_member1", payload: { kind: "approval.cancelled", approvalId: "apr_1234567890123456", title: "Deploy" }, expected: 'alex@acme.com cancelled approval "Deploy"' }
    ];

    for (const [index, sample] of samples.entries()) {
      const event: ActivityEvent = { seq: index + 1, at, actorId: sample.actorId, payload: sample.payload };
      const presented = presentActivityEvent(event, members);
      assert.equal(presented.summary, sample.expected);
    }
  });

  it("merges live and paged activity events newest-first without duplicates", () => {
    const e1: ActivityEvent = { seq: 1, at, actorId: "user_owner1", payload: { kind: "org.created", name: "Acme" } };
    const e2: ActivityEvent = { seq: 2, at, actorId: "user_owner1", payload: { kind: "org.renamed", name: "Acme 2" } };
    const e3: ActivityEvent = { seq: 3, at, actorId: "user_owner1", payload: { kind: "invite.created", inviteId: "inv_1234567890123456", role: "member" } };

    const merged = mergeActivityEvents([e2, e1], [e3, e2]);
    assert.deepEqual(merged.map((entry) => entry.seq), [3, 2, 1]);
  });
});

describe("organization selection", () => {
  const view: OrganizationView = {
    signedIn: true,
    pendingInvite: null,
    activeOrg: null,
    servers: [
      {
        origin: "https://teams.withnora.run",
        name: "Nora Cloud",
        isNoraCloud: true,
        status: "ready",
        error: null,
        orgs: [{ id: "org_aaaaaaaaaaaaaaaa", name: "Acme", role: "owner", joinedAt: at }]
      },
      {
        origin: "https://nora.corp.example",
        name: "Corp Nora",
        isNoraCloud: false,
        status: "ready",
        error: null,
        orgs: [{ id: "org_bbbbbbbbbbbbbbbb", name: "Corp", role: "member", joinedAt: at }]
      }
    ]
  };

  it("preserves selected org when still present and falls back to the first org when removed", () => {
    const flat = flattenOrganizations(view);
    assert.equal(flat.length, 2);
    const kept = resolveSelectedOrg(flat, { server: "https://nora.corp.example", orgId: "org_bbbbbbbbbbbbbbbb" });
    assert.equal(kept?.org.name, "Corp");

    const fallback = resolveSelectedOrg(flat, { server: "https://nora.corp.example", orgId: "org_cccccccccccccccc" });
    assert.equal(fallback?.org.name, "Acme");
  });

  it("derives clean monograms and role descriptions", () => {
    assert.equal(organizationInitials("Acme Operations"), "AO");
    assert.equal(organizationInitials("Nora"), "NO");
    assert.equal(organizationInitials("   "), "");
    assert.ok(roleDescription("owner").length > 0);
    assert.ok(roleDescription("member").length > 0);
  });
});
