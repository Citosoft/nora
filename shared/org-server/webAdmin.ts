import { z } from "zod";
import { serverOriginSchema } from "./serverTokens";

/** Where an org server serves its web admin. The site's build uses the same base path. */
export const WEB_ADMIN_PATH = "/admin";
export const WEB_ADMIN_CONFIG_PATH = `${WEB_ADMIN_PATH}/config.json`;
/** Files under here carry a content hash in their name, so they never change. */
export const WEB_ADMIN_ASSETS_PATH = `${WEB_ADMIN_PATH}/assets`;

/** Where someone subscribes to Nora Plus for themselves. It needs no organisation. */
export const WEB_ADMIN_PLUS_PATH = `${WEB_ADMIN_PATH}/plus`;

/** Where an invite is accepted in the browser. The page moves the code out of the address before anything else loads. */
export const WEB_ADMIN_JOIN_PATH = `${WEB_ADMIN_PATH}/join`;

export function webAdminJoinPath(orgId: string, code: string): string {
  return `${WEB_ADMIN_JOIN_PATH}/${orgId}/${code}`;
}

export function webAdminOrgPath(orgId: string, page: string, itemId?: string): string {
  return [WEB_ADMIN_PATH, "orgs", orgId, page, ...(itemId === undefined ? [] : [itemId])].join("/");
}

/** Public settings the page reads at start, so one build serves every deployment. */
export const webAdminConfigSchema = z.object({
  serverName: z.string().min(1),
  clerkPublishableKey: z.string().min(1),
  /** The `remote-api` origin that exchanges a Clerk session for a server token. */
  tokenIssuer: serverOriginSchema,
  /** Whether this server charges, and so has a billing page. */
  billing: z.boolean()
}).strict();
