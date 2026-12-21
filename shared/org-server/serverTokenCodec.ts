import { SERVER_TOKEN_LIMITS, SERVER_TOKEN_TYPE } from "./constants";
import { serverTokenClaimsSchema } from "./serverTokens";
import type {
  ServerTokenClaims,
  ServerTokenPrivateJwk,
  ServerTokenPublicJwk,
  ServerTokenVerification,
  ServerTokenVerifyOptions
} from "@shared/types/org-server/serverTokens.types";

/**
 * ES256 JWT encoding for server tokens using only WebCrypto, so the same code signs in `remote-api` and verifies in
 * any org server (Cloudflare, `workerd`, Node). WebCrypto ECDSA signatures are already the raw r||s form JWS uses.
 */
const ALGORITHM = { name: "ECDSA", namedCurve: "P-256" } as const;
const SIGNATURE = { name: "ECDSA", hash: "SHA-256" } as const;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

export async function signServerToken(privateJwk: ServerTokenPrivateJwk, claims: ServerTokenClaims): Promise<string> {
  const key = await crypto.subtle.importKey("jwk",
    { kty: privateJwk.kty, crv: privateJwk.crv, x: privateJwk.x, y: privateJwk.y, d: privateJwk.d, ext: true },
    ALGORITHM, false, ["sign"]);
  const header = { alg: "ES256", typ: SERVER_TOKEN_TYPE, kid: privateJwk.kid };
  const signingInput = `${encodeJson(header)}.${encodeJson(claims)}`;
  const signature = await crypto.subtle.sign(SIGNATURE, key, encoder.encode(signingInput));
  return `${signingInput}.${base64UrlEncode(new Uint8Array(signature))}`;
}

/** Never throws: every failure is a typed reason so callers can answer a uniform 401 and still log why. */
export async function verifyServerToken(token: string, options: ServerTokenVerifyOptions): Promise<ServerTokenVerification> {
  if (token.length > SERVER_TOKEN_LIMITS.maxTokenLength) return { ok: false, reason: "malformed" };
  const parts = token.split(".");
  if (parts.length !== 3) return { ok: false, reason: "malformed" };
  const [encodedHeader, encodedClaims, encodedSignature] = parts as [string, string, string];

  const header = decodeJson(encodedHeader);
  if (!isRecord(header) || header.alg !== "ES256" || header.typ !== SERVER_TOKEN_TYPE || typeof header.kid !== "string") {
    return { ok: false, reason: "malformed" };
  }
  const jwk = options.keys.find((candidate) => candidate.kid === header.kid);
  if (jwk === undefined) return { ok: false, reason: "unknown-key" };

  const signature = base64UrlDecode(encodedSignature);
  if (signature === null) return { ok: false, reason: "malformed" };
  const valid = await verifySignature(jwk, signature, `${encodedHeader}.${encodedClaims}`);
  if (!valid) return { ok: false, reason: "bad-signature" };

  const parsed = serverTokenClaimsSchema.safeParse(decodeJson(encodedClaims));
  if (!parsed.success) return { ok: false, reason: "malformed" };
  const claims = parsed.data;
  if (claims.iss !== options.issuer) return { ok: false, reason: "wrong-issuer" };
  if (claims.aud !== options.audience) return { ok: false, reason: "wrong-audience" };
  const nowSeconds = Math.floor(options.now.getTime() / 1000);
  const skew = SERVER_TOKEN_LIMITS.clockSkewSeconds;
  if (claims.exp + skew <= nowSeconds) return { ok: false, reason: "expired" };
  if (claims.iat - skew > nowSeconds || claims.exp - claims.iat > SERVER_TOKEN_LIMITS.lifetimeSeconds + skew) {
    return { ok: false, reason: "malformed" };
  }
  return { ok: true, claims };
}

/** Public half of a private signing key, for publishing in the JWKS. */
export function publicJwkFromPrivate(privateJwk: ServerTokenPrivateJwk): ServerTokenPublicJwk {
  return { kty: "EC", crv: "P-256", x: privateJwk.x, y: privateJwk.y, kid: privateJwk.kid, alg: "ES256", use: "sig" };
}

async function verifySignature(jwk: ServerTokenPublicJwk, signature: Uint8Array<ArrayBuffer>, signingInput: string): Promise<boolean> {
  try {
    const key = await crypto.subtle.importKey("jwk", { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y, ext: true },
      ALGORITHM, false, ["verify"]);
    return await crypto.subtle.verify(SIGNATURE, key, signature, encoder.encode(signingInput));
  } catch {
    return false;
  }
}

function encodeJson(value: unknown): string {
  return base64UrlEncode(encoder.encode(JSON.stringify(value)));
}

function decodeJson(segment: string): unknown {
  const bytes = base64UrlDecode(segment);
  if (bytes === null) return null;
  try {
    return JSON.parse(decoder.decode(bytes));
  } catch {
    return null;
  }
}

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlDecode(segment: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[A-Za-z0-9_-]*$/.test(segment)) return null;
  try {
    const binary = atob(segment.replace(/-/g, "+").replace(/_/g, "/"));
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    return bytes;
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
