import type { Experience, Personalization, RoleSelection } from "@shared/types/personalization/roles.types";

/** Roles whose work centres on code or interface building start in Developer; everyone else starts in Work. */
const DEVELOPER_ROLES: ReadonlySet<RoleSelection["id"]> = new Set(["developer", "designer"]);

/** App roles select the layout. A workspace override affects only that workspace’s conversations. */
export function defaultExperience(role: Pick<RoleSelection, "id">): Experience {
  return DEVELOPER_ROLES.has(role.id) ? "developer" : "work";
}

export function effectiveExperience({ defaultRole }: Pick<Personalization, "defaultRole">): Experience {
  return defaultRole ? defaultExperience(defaultRole) : "developer";
}
