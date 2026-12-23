import type { OrgWorkerBindings, OrgWorkerConfig } from "../types/env.types";
import type { WebAdminDeps } from "../types/webAdmin.types";

/** The web admin needs a Clerk key and the built files; without either the server simply has no `/admin`. */
export function cloudflareWebAdmin(env: OrgWorkerBindings, config: OrgWorkerConfig): WebAdminDeps | null {
  const { ASSETS: assets } = env;
  if (config.clerkPublishableKey === null || assets === undefined) return null;
  return {
    clerkPublishableKey: config.clerkPublishableKey,
    tokenIssuer: config.tokenIssuer,
    asset: (path) => assets.fetch(new URL(path, config.publicOrigin))
  };
}
