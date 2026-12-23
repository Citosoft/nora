import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { flattenOrganizations, resolveSelectedOrg, roleDescription } from "@/components/app/logic/organizations/orgSelection";
import { orgWebAdminUrl } from "@/components/app/logic/organizations/orgWebAdmin";
import { organizationInitials } from "@shared/org-server/memberPresentation";
import type { OrganizationView } from "@shared/types/org-server/gateway.types";

const at = "2026-12-11T12:00:00.000Z";

describe("organization selection", () => {
  const view: OrganizationView = {
    signedIn: true,
    pendingInvite: null,
    activeOrg: null,
    servers: [
      {
        origin: "https://teams.withnora.run",
        name: "Nora Cloud",
        isNoraCloud: true, hasWebAdmin: true,
        status: "ready",
        error: null,
        orgs: [{ id: "org_aaaaaaaaaaaaaaaa", name: "Acme", role: "owner", joinedAt: at }]
      },
      {
        origin: "https://nora.corp.example",
        name: "Corp Nora",
        isNoraCloud: false, hasWebAdmin: false,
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

  it("links to the matching web admin page only on servers that have one", () => {
    const [cloud, corp] = flattenOrganizations(view);
    assert.ok(cloud && corp);
    assert.equal(orgWebAdminUrl(cloud, "insights"), "https://teams.withnora.run/admin/orgs/org_aaaaaaaaaaaaaaaa/usage");
    assert.equal(orgWebAdminUrl(corp, "insights"), null);
  });

  it("derives clean monograms and role descriptions", () => {
    assert.equal(organizationInitials("Acme Operations"), "AO");
    assert.equal(organizationInitials("Nora"), "NO");
    assert.equal(organizationInitials("   "), "");
    assert.ok(roleDescription("owner").length > 0);
    assert.ok(roleDescription("member").length > 0);
  });
});
