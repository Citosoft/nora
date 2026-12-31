export type OrgPageId = "members" | "invites" | "approvals" | "library" | "usage" | "activity" | "governance" | "billing" | "settings";

export type AdminRoute =
  | { readonly kind: "home" }
  /** Accepting an invite, whose code is kept out of the address (`logic/pendingInvite.ts`). */
  | { readonly kind: "join" }
  /** The signed-in person's own Nora Plus, which needs no organisation. */
  | { readonly kind: "plus" }
  /** `itemId` is one approval or library item; only those pages have items. */
  | { readonly kind: "org"; readonly orgId: string; readonly page: OrgPageId; readonly itemId?: string };

export type Navigate = (route: AdminRoute) => void;

export interface AdminNavigation {
  readonly route: AdminRoute;
  readonly navigate: Navigate;
}

/** What someone is about to do, which decides what the sign-in page says. */
export type SignInPurpose = "admin" | "join" | "plus";
/** Nora Plus has its own page to sign in from. */
export type ConsoleSignInPurpose = Exclude<SignInPurpose, "plus">;
