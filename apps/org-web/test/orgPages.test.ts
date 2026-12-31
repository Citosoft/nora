import { describe, expect, it } from "vitest";
import { roleAllows } from "@shared/org-server/roles";
import type { OrgRole } from "@shared/types/org-server/roles.types";
import type { Invite } from "@shared/types/org-server/organizations.types";
import { inviteAudience, isInviteOpen } from "@/logic/invites";
import { webAdminJoinPath } from "@shared/org-server/webAdmin";
import { inviteFromPath } from "@/logic/pendingInvite";
import { pagesFor } from "@/logic/orgPages";
import { parseRoute, routePath } from "@/logic/routes";
import type { AdminRoute } from "@/types/route.types";

const ORG = "org_aaaaaaaaaaaaaaaaaaaa";
const APPROVAL = "apr_aaaaaaaaaaaaaaaaaaaa";
const LIBRARY_ITEM = "lib_aaaaaaaaaaaaaaaaaaaa";

describe("admin routes", () => {
  it("round-trips every page", () => {
    const routes: AdminRoute[] = [{ kind: "home" }, { kind: "org", orgId: ORG, page: "members" }, { kind: "org", orgId: ORG, page: "settings" },
      { kind: "join" }, { kind: "plus" }, { kind: "org", orgId: ORG, page: "approvals", itemId: APPROVAL }, { kind: "org", orgId: ORG, page: "library", itemId: LIBRARY_ITEM }];
    for (const route of routes) expect(parseRoute(routePath(route))).toEqual(route);
  });

  it("falls back for addresses it does not know", () => {
    expect(parseRoute("/admin/orgs/nonsense/members")).toEqual({ kind: "home" });
    expect(parseRoute("/admin/elsewhere")).toEqual({ kind: "home" });
    expect(parseRoute(`/admin/orgs/${ORG}/unknown`)).toEqual({ kind: "org", orgId: ORG, page: "members" });
    expect(parseRoute(`/admin/orgs/${ORG}/approvals/${LIBRARY_ITEM}`)).toEqual({ kind: "org", orgId: ORG, page: "approvals" });
    expect(parseRoute(`/admin/orgs/${ORG}/members/${APPROVAL}`)).toEqual({ kind: "org", orgId: ORG, page: "members" });
  });
});

describe("invite links", () => {
  it("are read from the address the join page links to", () => {
    const code = "c".repeat(32);
    expect(inviteFromPath(webAdminJoinPath(ORG, code))).toEqual({ orgId: ORG, code });
    for (const path of ["/admin/join", "/admin/join/", `/admin/join/${ORG}`, `/admin/join/${ORG}/short`, `/admin/join/${ORG}/${code}/more`]) expect(inviteFromPath(path)).toBeNull();
  });
});

describe("invites", () => {
  const now = Date.parse("2026-12-22T12:00:00Z");
  const invite: Invite = { id: "inv_aaaaaaaaaaaaaaaaaaaa", role: "member", emailDomain: null, createdBy: "user_ada",
    createdAt: "2026-12-20T12:00:00Z", expiresAt: "2026-12-27T12:00:00Z", uses: 0, maxUses: 2, revoked: false };

  it("are open until revoked, used up or expired", () => {
    expect(isInviteOpen(invite, now)).toBe(true);
    expect(isInviteOpen({ ...invite, revoked: true }, now)).toBe(false);
    expect(isInviteOpen({ ...invite, uses: 2 }, now)).toBe(false);
    expect(isInviteOpen({ ...invite, expiresAt: "2026-12-21T12:00:00Z" }, now)).toBe(false);
  });

  it("say who can use them", () => {
    expect(inviteAudience({ ...invite, email: "alex@acme.com" })).toBe("alex@acme.com");
    expect(inviteAudience({ ...invite, emailDomain: "acme.com" })).toBe("Anyone at acme.com");
    expect(inviteAudience(invite)).toBe("Anyone with the link");
  });
});

describe("pages", () => {
  it("are limited by role", () => {
    const pages = (role: OrgRole) => pagesFor((permission) => roleAllows(role, permission), true);
    expect(pages("owner")).toEqual(["members", "invites", "approvals", "library", "usage", "activity", "governance", "billing", "settings"]);
    expect(pages("admin")).toEqual(["members", "invites", "approvals", "library", "usage", "activity", "governance"]);
    expect(pages("member")).toEqual(["members", "approvals", "library", "usage", "activity", "governance"]);
  });

  it("leave out billing on a server that does not charge", () => {
    expect(pagesFor(() => true, false)).not.toContain("billing");
  });
});
