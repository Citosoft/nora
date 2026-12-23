import type { CreateInviteRequest } from "./organizations.types";
import type { OrgRole } from "./roles.types";

export type InviteRole = Exclude<OrgRole, "owner">;

/** An invite form as typed. `email` locks the invite to one account; `link` can be used by several people. */
export type InviteDraft =
  | { readonly mode: "email"; readonly role: InviteRole; readonly expiresInHours: number; readonly email: string }
  | { readonly mode: "link"; readonly role: InviteRole; readonly expiresInHours: number; readonly emailDomain: string; readonly maxUses: string };

export type InviteDraftResult =
  | { readonly ok: true; readonly input: CreateInviteRequest }
  | { readonly ok: false; readonly message: string };
