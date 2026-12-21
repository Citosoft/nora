import type { OrganizationView, OrgRef, OrgServerView } from "@shared/types/org-server/gateway.types";
import type { ActiveOrgRef } from "@main/types/org-server/activeOrg.types";

/**
 * The session's single active org (see the single-active-org decision): the user's saved choice while they still belong
 * to it, otherwise the first org of the first server with one. A choice that is not listed (yet) is kept but not used.
 */
export function resolveActiveOrgRef(servers: readonly Pick<OrgServerView, "origin" | "orgs">[], preferred: OrgRef | null): OrgRef | null {
  if (preferred && servers.some((server) => server.origin === preferred.server && server.orgs.some((org) => org.id === preferred.orgId))) {
    return preferred;
  }
  for (const server of servers) {
    const first = server.orgs[0];
    if (first) return { server: server.origin, orgId: first.id };
  }
  return null;
}

/** The active org with its name, for features (policies, approvals, usage) that govern or label the session. */
export function activeOrgFromView(view: OrganizationView | null): ActiveOrgRef | null {
  if (!view?.signedIn || !view.activeOrg) return null;
  const { server, orgId } = view.activeOrg;
  const org = view.servers.find((entry) => entry.origin === server)?.orgs.find((entry) => entry.id === orgId);
  return org ? { server, orgId, orgName: org.name } : null;
}
