import { REMOTE_LIMITS, REMOTE_WEB_APP_ORIGIN, RUNTIME_HOSTNAME_SUFFIX } from "@shared/remote-access/constants";
import { SERVER_TOKEN_ISSUER } from "@shared/org-server/constants";
import { serverOriginSchema, serverTokenPrivateJwkSchema } from "@shared/org-server/serverTokens";
import { z } from "zod";
import type { WorkerConfig } from "./types/env.types";

/** Keeps the Clerk directory comfortably under the 8 KB private-metadata limit. */
const MAX_RUNTIMES_CEILING = 10;

const rateLimitBindingSchema = z.custom<RateLimit>(
  (value) => typeof value === "object" && value !== null && "limit" in value && typeof value.limit === "function",
  "Expected a Workers Rate Limiting binding"
);

/** A private ES256 JWK as JSON. Optional so a missing key disables only server sign-in. */
const signingKeySchema = z.string().transform((raw, context) => {
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    context.addIssue({ code: "custom", message: "SERVER_TOKEN_SIGNING_KEY must be JSON" });
    return z.NEVER;
  }
}).pipe(serverTokenPrivateJwkSchema);

/** A comma-separated list of exact origins (scheme://host[:port]); wildcards are rejected. */
const allowedOriginsSchema = z
  .string()
  .transform((raw) => raw.split(",").map((origin) => origin.trim()).filter((origin) => origin.length > 0))
  .pipe(z.array(z.string().refine(isExactOrigin, "Each allowed origin must be an exact origin")).min(1));

/** Origins that may only sign in to their own org server. Empty turns browser sign-in off. */
const serverSignInOriginsSchema = z
  .string()
  .transform((raw) => raw.split(",").map((origin) => origin.trim()).filter((origin) => origin.length > 0))
  .pipe(z.array(serverOriginSchema));

const hostnameSuffixSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/, "Invalid hostname suffix");

const envSchema = z.object({
  CLERK_SECRET_KEY: z.string().regex(/^sk_(?:test|live)_\S+$/),
  CLERK_PUBLISHABLE_KEY: z.string().regex(/^pk_(?:test|live)_[A-Za-z0-9+/=_-]+$/),
  CLOUDFLARE_API_TOKEN: z.string().min(1),
  CLOUDFLARE_ACCOUNT_ID: z.string().regex(/^[a-f0-9]{32}$/),
  CLOUDFLARE_ZONE_ID: z.string().regex(/^[a-f0-9]{32}$/),
  HOSTNAME_SECRET: z.string().min(32, "HOSTNAME_SECRET must be at least 32 characters"),
  // Optional so a missing push secret disables only `/v1/push/send`, not the runtime directory.
  EXPO_ACCESS_TOKEN: z.string().trim().min(1).optional(),
  // Optional so a missing secret disables only `/v1/webhooks/clerk`.
  CLERK_WEBHOOK_SIGNING_SECRET: z.string().regex(/^whsec_\S+$/).optional(),
  SERVER_TOKEN_SIGNING_KEY: signingKeySchema.optional(),
  SERVER_TOKEN_ISSUER: serverOriginSchema.default(SERVER_TOKEN_ISSUER),
  RUNTIME_HOSTNAME_SUFFIX: hostnameSuffixSchema.default(RUNTIME_HOSTNAME_SUFFIX),
  MAX_RUNTIMES_PER_USER: z.coerce.number().int().min(1).max(MAX_RUNTIMES_CEILING).default(REMOTE_LIMITS.maxRuntimesPerUser),
  SERVER_BOTS_TRIAL_DAYS: z.coerce.number().int().min(1).max(365).optional(),
  PLUS_URL: z.string().url().startsWith("https://").optional(),
  ALLOWED_ORIGINS: allowedOriginsSchema.default([REMOTE_WEB_APP_ORIGIN]),
  SERVER_SIGN_IN_ORIGINS: serverSignInOriginsSchema.default([]),
  GENERAL_RATE_LIMITER: rateLimitBindingSchema,
  PROVISION_RATE_LIMITER: rateLimitBindingSchema,
  PUSH_RATE_LIMITER: rateLimitBindingSchema,
  SERVER_SETUP_RATE_LIMITER: rateLimitBindingSchema
}).refine((value) => !value.SERVER_SIGN_IN_ORIGINS.some((origin) => value.ALLOWED_ORIGINS.includes(origin)),
  "An origin limited to server sign-in cannot also have full access");

function isExactOrigin(value: string): boolean {
  try {
    const url = new URL(value);
    return (url.protocol === "https:" || url.protocol === "http:") && url.origin === value;
  } catch {
    return false;
  }
}

/** Returns null on any misconfiguration; callers answer with a generic 500 so nothing about the env leaks. */
export function parseWorkerConfig(env: unknown): WorkerConfig | null {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) return null;
  const value = parsed.data;
  return {
    clerkSecretKey: value.CLERK_SECRET_KEY,
    clerkPublishableKey: value.CLERK_PUBLISHABLE_KEY,
    cloudflareApiToken: value.CLOUDFLARE_API_TOKEN,
    cloudflareAccountId: value.CLOUDFLARE_ACCOUNT_ID,
    cloudflareZoneId: value.CLOUDFLARE_ZONE_ID,
    hostnameSecret: value.HOSTNAME_SECRET,
    expoAccessToken: value.EXPO_ACCESS_TOKEN ?? null,
    clerkWebhookSigningSecret: value.CLERK_WEBHOOK_SIGNING_SECRET ?? null,
    serverTokenSigningKey: value.SERVER_TOKEN_SIGNING_KEY ?? null,
    serverTokenIssuer: value.SERVER_TOKEN_ISSUER,
    runtimeHostnameSuffix: value.RUNTIME_HOSTNAME_SUFFIX,
    maxRuntimesPerUser: value.MAX_RUNTIMES_PER_USER,
    serverBotsTrialDays: value.SERVER_BOTS_TRIAL_DAYS ?? null,
    plusUrl: value.PLUS_URL ?? null,
    allowedOrigins: value.ALLOWED_ORIGINS,
    serverSignInOrigins: value.SERVER_SIGN_IN_ORIGINS,
    generalRateLimiter: value.GENERAL_RATE_LIMITER,
    provisionRateLimiter: value.PROVISION_RATE_LIMITER,
    pushRateLimiter: value.PUSH_RATE_LIMITER,
    serverSetupRateLimiter: value.SERVER_SETUP_RATE_LIMITER
  };
}
