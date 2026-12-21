import { SERVER_TOKEN_ISSUER, SERVER_TOKEN_JWKS_URL } from "@shared/org-server/constants";
import { serverOriginSchema } from "@shared/org-server/serverTokens";
import { z } from "zod";
import type { OrgWorkerConfig } from "./types/env.types";

/**
 * The only settings that differ between Nora Cloud and a self-hosted server. Sign-in always comes from Nora, so a
 * self-hosted server needs no Clerk keys: just its own public origin.
 */
const envSchema = z.object({
  PUBLIC_ORIGIN: serverOriginSchema,
  SERVER_NAME: z.string().trim().min(1).max(120).default("Nora"),
  TOKEN_ISSUER: z.string().url().default(SERVER_TOKEN_ISSUER),
  JWKS_URL: z.string().url().default(SERVER_TOKEN_JWKS_URL)
});

/** Null on any misconfiguration; callers answer with a generic 500 so nothing about the environment leaks. */
export function parseOrgWorkerConfig(env: unknown): OrgWorkerConfig | null {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) return null;
  return {
    publicOrigin: parsed.data.PUBLIC_ORIGIN,
    serverName: parsed.data.SERVER_NAME,
    tokenIssuer: parsed.data.TOKEN_ISSUER,
    jwksUrl: parsed.data.JWKS_URL
  };
}
