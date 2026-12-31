export type OrgRoute =
  | { readonly kind: "discovery" }
  /** Public HTML page an invite link opens in a browser. */
  | { readonly kind: "join-page"; readonly rawOrgId: string; readonly rawCode: string }
  /** Public HTML handoff page an approval notification link opens in a browser. */
  | { readonly kind: "approve-page"; readonly rawOrgId: string; readonly rawApprovalId: string }
  /** Public HTML handoff page a shared thread link opens in a browser. */
  | { readonly kind: "thread-page"; readonly rawOrgId: string; readonly rawThreadId: string }
  /** The web admin site: its files, its settings and every page inside it. */
  | { readonly kind: "web-admin"; readonly pathname: string }
  | { readonly kind: "list-orgs" }
  | { readonly kind: "create-org" }
  | { readonly kind: "org-detail"; readonly rawOrgId: string }
  | { readonly kind: "rename-org"; readonly rawOrgId: string }
  | { readonly kind: "delete-org"; readonly rawOrgId: string }
  /** The caller's own Nora Plus. */
  | { readonly kind: "get-plus" | "open-plus-checkout" | "open-plus-portal" }
  | { readonly kind: "get-billing"; readonly rawOrgId: string }
  | { readonly kind: "open-checkout"; readonly rawOrgId: string }
  | { readonly kind: "open-billing-portal"; readonly rawOrgId: string }
  | { readonly kind: "update-member"; readonly rawOrgId: string; readonly rawUserId: string }
  | { readonly kind: "remove-member"; readonly rawOrgId: string; readonly rawUserId: string }
  | { readonly kind: "list-invites"; readonly rawOrgId: string }
  | { readonly kind: "create-invite"; readonly rawOrgId: string }
  | { readonly kind: "revoke-invite"; readonly rawOrgId: string; readonly rawInviteId: string }
  | { readonly kind: "join"; readonly rawOrgId: string }
  | { readonly kind: "preview-invite"; readonly rawOrgId: string }
  | { readonly kind: "list-library"; readonly rawOrgId: string }
  | { readonly kind: "publish"; readonly rawOrgId: string }
  | { readonly kind: "library-item"; readonly rawOrgId: string; readonly rawItemId: string }
  | { readonly kind: "remove-library-item"; readonly rawOrgId: string; readonly rawItemId: string }
  | { readonly kind: "library-version"; readonly rawOrgId: string; readonly rawItemId: string; readonly rawVersion: string }
  | { readonly kind: "record-install"; readonly rawOrgId: string; readonly rawItemId: string }
  | { readonly kind: "list-approvals"; readonly rawOrgId: string }
  | { readonly kind: "create-approval"; readonly rawOrgId: string }
  | { readonly kind: "get-approval"; readonly rawOrgId: string; readonly rawApprovalId: string }
  | { readonly kind: "respond-approval"; readonly rawOrgId: string; readonly rawApprovalId: string }
  | { readonly kind: "cancel-approval"; readonly rawOrgId: string; readonly rawApprovalId: string }
  | { readonly kind: "get-policy"; readonly rawOrgId: string }
  | { readonly kind: "update-policy"; readonly rawOrgId: string }
  | { readonly kind: "list-activity"; readonly rawOrgId: string }
  | { readonly kind: "ingest-usage"; readonly rawOrgId: string }
  | { readonly kind: "usage-summary"; readonly rawOrgId: string }
  | { readonly kind: "list-threads"; readonly rawOrgId: string }
  | { readonly kind: "create-thread"; readonly rawOrgId: string }
  | { readonly kind: "get-thread"; readonly rawOrgId: string; readonly rawThreadId: string }
  | { readonly kind: "delete-thread"; readonly rawOrgId: string; readonly rawThreadId: string }
  | { readonly kind: "post-thread-messages"; readonly rawOrgId: string; readonly rawThreadId: string }
  | { readonly kind: "add-thread-participants"; readonly rawOrgId: string; readonly rawThreadId: string }
  | { readonly kind: "remove-thread-participant"; readonly rawOrgId: string; readonly rawThreadId: string; readonly rawUserId: string }
  | { readonly kind: "mark-thread-read"; readonly rawOrgId: string; readonly rawThreadId: string }
  | { readonly kind: "events"; readonly rawOrgId: string };

export type RouteMatch =
  | { readonly kind: "matched"; readonly route: OrgRoute }
  | { readonly kind: "not-found" }
  | { readonly kind: "method-not-allowed"; readonly allow: readonly string[] };
