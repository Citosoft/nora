import type { OrgRole } from "./roles.types";

export interface RoleOptionMeta {
  readonly value: OrgRole;
  readonly label: string;
  readonly description: string;
}
