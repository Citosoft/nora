import { z } from "zod";
import { SERVER_TOKEN_LIMITS, SERVER_TOKEN_TYPE } from "./constants";

/**
 * Server tokens prove a Nora account's identity to one org server. The desktop exchanges its Clerk session at
 * `remote-api` for a token bound to that server's origin (`aud`), so a self-hosted server can never replay what it
 * receives against Nora Cloud or another server. Raw Clerk tokens are never sent to org servers.
 */

/** Loopback origins are allowed so a server can be developed locally (`wrangler dev`, `workerd`). */
const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** Returns the canonical origin when `value` is an exact https origin (or a loopback http origin), otherwise null. */
export function normalizeServerOrigin(value: string): string | null {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.username !== "" || url.password !== "") return null;
  const secure = url.protocol === "https:";
  const loopback = url.protocol === "http:" && LOOPBACK_HOSTS.has(url.hostname);
  if (!secure && !loopback) return null;
  const trimmed = value.endsWith("/") ? value.slice(0, -1) : value;
  return url.origin === trimmed ? url.origin : null;
}

/** Reads a server address the way people type it (`nora.acme.com`, `https://nora.acme.com/`) as an origin, or null. */
export function parseServerAddress(value: string): string | null {
  const trimmed = value.trim();
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const url = new URL(withScheme);
    if (url.username !== "" || url.password !== "" || url.pathname !== "/" || url.search !== "" || url.hash !== "") return null;
    return normalizeServerOrigin(url.origin);
  } catch {
    return null;
  }
}

export const serverOriginSchema = z.string().max(256).transform((value, context) => {
  const origin = normalizeServerOrigin(value);
  if (origin === null) {
    context.addIssue({ code: "custom", message: "Server address must be an https origin, such as https://nora.example.com" });
    return z.NEVER;
  }
  return origin;
});

export const issueServerTokenRequestSchema = z.object({ audience: serverOriginSchema }).strict();
export const issueServerTokenResponseSchema = z.object({
  token: z.string().min(1).max(SERVER_TOKEN_LIMITS.maxTokenLength),
  expiresAt: z.string().datetime()
}).strict();

/** Clerk user IDs are URL-safe; anything else is refused so the ID is safe in storage keys and WebSocket tags. */
export const noraUserIdSchema = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);

export const serverTokenClaimsSchema = z.object({
  iss: z.string().url(),
  sub: noraUserIdSchema,
  aud: z.string().min(1),
  iat: z.number().int().nonnegative(),
  exp: z.number().int().positive(),
  typ: z.literal(SERVER_TOKEN_TYPE),
  /** Primary email from the Nora account; null when the account has none. */
  email: z.string().email().max(320).nullable(),
  emailVerified: z.boolean(),
  name: z.string().max(200).nullable()
}).strict();

const jwkSchema = z.object({
  kty: z.literal("EC"),
  crv: z.literal("P-256"),
  x: z.string().min(1),
  y: z.string().min(1),
  kid: z.string().min(1).max(64),
  alg: z.literal("ES256").optional(),
  use: z.literal("sig").optional()
});
export const serverTokenPublicJwkSchema = jwkSchema.strict();
export const serverTokenPrivateJwkSchema = jwkSchema.extend({ d: z.string().min(1) }).strict();
export const serverTokenJwksSchema = z.object({ keys: z.array(serverTokenPublicJwkSchema).min(1).max(5) }).strict();
