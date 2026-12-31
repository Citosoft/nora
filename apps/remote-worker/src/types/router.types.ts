export type DirectoryRoute =
  | { readonly kind: "provision" }
  | { readonly kind: "list" }
  | { readonly kind: "rename"; readonly rawInstallationId: string }
  | { readonly kind: "delete"; readonly rawInstallationId: string }
  | { readonly kind: "rotate"; readonly rawInstallationId: string }
  | { readonly kind: "push-register" }
  | { readonly kind: "push-unregister"; readonly rawDeviceId: string }
  | { readonly kind: "push-send" }
  | { readonly kind: "plan" }
  | { readonly kind: "start-server-bots-trial" }
  | { readonly kind: "server-token" }
  /** From Clerk, not a person: checked by its signature instead of a session. */
  | { readonly kind: "clerk-webhook" }
  /** Public: the keys org servers use to verify server tokens. Served before authentication. */
  | { readonly kind: "jwks" };

/** Routes that act for a signed-in person. */
export type SessionRoute = Exclude<DirectoryRoute, { readonly kind: "jwks" | "clerk-webhook" }>;

export type RouteMatch =
  | { readonly kind: "matched"; readonly route: DirectoryRoute }
  | { readonly kind: "not-found" }
  | { readonly kind: "method-not-allowed"; readonly allow: readonly string[] };
