export type OrgPageId = "members" | "invites" | "approvals" | "library" | "usage" | "activity" | "governance" | "billing" | "settings";

export type AdminRoute =
  | { readonly kind: "home" }
  /** Accepting an invite, whose code is kept out of the address (`logic/pendingInvite.ts`). */
  | { readonly kind: "join" }
  /** `itemId` is one approval or library item; only those pages have items. */
  | { readonly kind: "org"; readonly orgId: string; readonly page: OrgPageId; readonly itemId?: string };

export type Navigate = (route: AdminRoute) => void;

export interface AdminNavigation {
  readonly route: AdminRoute;
  readonly navigate: Navigate;
}
