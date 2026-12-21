import type { ORG_PERMISSIONS, ORG_ROLES } from "@shared/org-server/roles";

export type OrgRole = (typeof ORG_ROLES)[number];
export type OrgPermission = (typeof ORG_PERMISSIONS)[number];
