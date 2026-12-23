import { ORG_ROLE_META } from "@shared/org-server/memberPresentation";
import type { OrganizationView } from "@shared/types/org-server/gateway.types";
import type { OrgRole } from "@shared/types/org-server/roles.types";
import type { FlattenedOrg, OrgRef } from "@/components/app/types/organizations.types";

export function roleDescription(role: OrgRole): string {
  return ORG_ROLE_META.find((meta) => meta.value === role)?.description ?? "";
}

export function isOrgAdminRole(role: OrgRole): boolean {
  return role === "owner" || role === "admin";
}

export function flattenOrganizations(view: OrganizationView | null): FlattenedOrg[] {
  if (!view || !view.signedIn) return [];
  const list: FlattenedOrg[] = [];
  for (const server of view.servers) {
    for (const org of server.orgs) {
      list.push({
        server: server.origin,
        serverName: server.name,
        isNoraCloud: server.isNoraCloud,
        hasWebAdmin: server.hasWebAdmin,
        org
      });
    }
  }
  return list;
}

export function orgRefKey(ref: OrgRef): string {
  return `${ref.server}\n${ref.orgId}`;
}

export function resolveSelectedOrg(orgs: readonly FlattenedOrg[], current: OrgRef | null): FlattenedOrg | null {
  if (orgs.length === 0) return null;
  if (current) {
    const match = orgs.find((entry) => entry.server === current.server && entry.org.id === current.orgId);
    if (match) return match;
  }
  return orgs[0] ?? null;
}

export function serverDisplayHost(origin: string): string {
  try {
    return new URL(origin).host;
  } catch {
    return origin;
  }
}
