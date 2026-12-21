import type { OrganizationView } from "@shared/types/org-server/gateway.types";
import type { OrgMember } from "@shared/types/org-server/organizations.types";
import type { OrgRole } from "@shared/types/org-server/roles.types";
import type { FlattenedOrg, OrgRef, RoleOptionMeta } from "@/components/app/types/organizations.types";

export const ORG_ROLE_META: readonly RoleOptionMeta[] = [
  { value: "owner", label: "Owner", description: "Full control including renaming, roles and ownership." },
  { value: "admin", label: "Admin", description: "Manage members, invites and moderate the shared library." },
  { value: "builder", label: "Builder", description: "Publish bots, workflows and apps to the shared library." },
  { value: "member", label: "Member", description: "Install from the library and respond to approvals." }
];

const ROLE_LABELS: Readonly<Record<OrgRole, string>> = {
  owner: "Owner",
  admin: "Admin",
  builder: "Builder",
  member: "Member"
};

export function roleLabel(role: OrgRole): string {
  return ROLE_LABELS[role];
}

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

export function memberDisplayName(member: Pick<OrgMember, "name" | "email" | "userId">): string {
  const name = member.name?.trim();
  if (name) return name;
  const email = member.email?.trim();
  if (email) return email;
  return member.userId;
}

export function resolveMemberName(userId: string | null, members: readonly OrgMember[]): string {
  if (!userId) return "System";
  const match = members.find((entry) => entry.userId === userId);
  return match ? memberDisplayName(match) : userId;
}

export function serverDisplayHost(origin: string): string {
  try {
    return new URL(origin).host;
  } catch {
    return origin;
  }
}

export function organizationInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0] ?? ""}${words[1][0] ?? ""}`.toUpperCase();
}
