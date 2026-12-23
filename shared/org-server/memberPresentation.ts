import type { OrgMember } from "@shared/types/org-server/organizations.types";
import type { RoleOptionMeta } from "@shared/types/org-server/memberPresentation.types";
import type { OrgRole } from "@shared/types/org-server/roles.types";

export const ORG_ROLE_META: readonly RoleOptionMeta[] = [
  { value: "owner", label: "Owner", description: "Full control including renaming, roles and ownership." },
  { value: "admin", label: "Admin", description: "Manage members, invites and moderate the shared library." },
  { value: "builder", label: "Builder", description: "Publish bots, workflows and apps to the shared library." },
  { value: "member", label: "Member", description: "Install from the library and respond to approvals." }
];

export function roleLabel(role: OrgRole): string {
  return ORG_ROLE_META.find((meta) => meta.value === role)?.label ?? role;
}

export function memberDisplayName(member: Pick<OrgMember, "name" | "email" | "userId">): string {
  return member.name?.trim() || member.email?.trim() || member.userId;
}

export const FORMER_MEMBER_NAME = "A former member";

/** The name to show for a user ID in org records, which outlive membership. A null ID is the server acting by itself. */
export function resolveMemberName(userId: string | null, members: readonly OrgMember[]): string {
  if (!userId) return "System";
  const match = members.find((entry) => entry.userId === userId);
  return match ? memberDisplayName(match) : FORMER_MEMBER_NAME;
}

export function organizationInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "";
  if (words.length === 1) return (words[0] ?? "").slice(0, 2).toUpperCase();
  return `${words[0]?.[0] ?? ""}${words[1]?.[0] ?? ""}`.toUpperCase();
}
