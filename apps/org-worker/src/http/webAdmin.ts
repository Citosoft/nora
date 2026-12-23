import { clerkFrontendOrigin } from "@shared/clerk/publishableKey";
import { WEB_ADMIN_ASSETS_PATH, WEB_ADMIN_CONFIG_PATH, WEB_ADMIN_PATH, webAdminConfigSchema } from "@shared/org-server/webAdmin";
import { contractResponse, errorResponse } from "./responses";
import type { WebAdminPage } from "../types/webAdmin.types";

const CHALLENGE_ORIGIN = "https://challenges.cloudflare.com";
/** Clerk's fraud protection, which also connects on ports other than 443. */
const CLERK_PROTECT = "https://*.protect.clerk.com";

/** Scripts come only from this server, Clerk (sign-in and fraud protection) and Cloudflare's bot check. */
function contentSecurityPolicy(page: WebAdminPage): string {
  const clerk = clerkFrontendOrigin(page.clerkPublishableKey);
  return [
    "default-src 'none'",
    `script-src 'self' ${clerk} ${CHALLENGE_ORIGIN} ${CLERK_PROTECT}`,
    `connect-src 'self' ${clerk} ${page.tokenIssuer} ${CLERK_PROTECT}:*`,
    "img-src 'self' data: https://img.clerk.com",
    "font-src 'self'",
    // Clerk's components insert their own style elements.
    "style-src 'self' 'unsafe-inline'",
    "worker-src 'self' blob:",
    `frame-src ${CHALLENGE_ORIGIN} ${CLERK_PROTECT}`,
    "form-action 'self'",
    "base-uri 'none'",
    "frame-ancestors 'none'"
  ].join("; ");
}

/** Serves the built admin site. Any path that is not a file is a page inside the app, so it gets the app's HTML. */
export async function webAdminResponse(pathname: string, page: WebAdminPage): Promise<Response> {
  if (pathname === WEB_ADMIN_CONFIG_PATH) {
    const { serverName, clerkPublishableKey, tokenIssuer, billing } = page;
    return contractResponse(webAdminConfigSchema, { serverName, clerkPublishableKey, tokenIssuer, billing });
  }
  const isAsset = pathname.startsWith(`${WEB_ADMIN_ASSETS_PATH}/`);
  const file = await page.asset(isAsset ? pathname : `${WEB_ADMIN_PATH}/index.html`);
  if (!file.ok) return errorResponse("not-found", "Not found.");

  const headers = new Headers({
    "Content-Type": file.headers.get("Content-Type") ?? "application/octet-stream",
    "Cache-Control": isAsset ? "public, max-age=31536000, immutable" : "no-cache",
    "Content-Security-Policy": contentSecurityPolicy(page),
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY"
  });
  return new Response(file.body, { status: 200, headers });
}
