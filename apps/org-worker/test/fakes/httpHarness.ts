import { SERVER_TOKEN_ISSUER, SERVER_TOKEN_LIMITS, SERVER_TOKEN_TYPE } from "@shared/org-server/constants";
import { publicJwkFromPrivate, signServerToken } from "@shared/org-server/serverTokenCodec";
import { createServerTokenVerifier } from "../../src/auth/serverTokenVerifier";
import { createOrgHubCore, type OrgHubCore } from "../../src/core/orgHubCore";
import { createUserIndex } from "../../src/core/userIndex";
import { createOrgHandler } from "../../src/handler";
import { createSqliteDatabase } from "./sqliteDatabase";
import { TEST_SERVER_TOKEN_KEY } from "./serverTokenKey";
import type { AccountPlans, BillingService, PlusService } from "../../src/types/billing.types";
import type { OrgHubPort, UserHubPort } from "../../src/types/operations.types";
import type { HttpHarness } from "../types/httpHarness.types";

export const SERVER_ORIGIN = "https://nora.acme.com";
const BUILT_FILES = new Set(["/admin/index.html", "/admin/assets/app-abc123.js"]);
const NOW = new Date("2026-12-01T09:00:00.000Z");

/** The real handler, verifier and core, with org and user databases on Node's SQLite instead of Durable Objects. */
export function createHttpHarness(options: { readonly webAdmin?: boolean; readonly billing?: BillingService; readonly plus?: PlusService; readonly accountPlans?: AccountPlans } = {}): HttpHarness {
  let counter = 0;
  const clock = { now: () => NOW };
  const ids = { next: (prefix: "org" | "inv" | "lib" | "apr") => `${prefix}_${String(++counter).padStart(20, "0")}` };
  const orgCores = new Map<string, OrgHubCore>();
  const userIndexes = new Map<string, ReturnType<typeof createUserIndex>>();

  const orgCore = (orgId: string): OrgHubCore => {
    const existing = orgCores.get(orgId);
    if (existing !== undefined) return existing;
    const core = createOrgHubCore({ db: createSqliteDatabase(), clock, ids, charges: options.billing !== undefined, onInternalError: (error) => { throw error; } });
    orgCores.set(orgId, core);
    return core;
  };
  const userIndex = (userId: string) => {
    const existing = userIndexes.get(userId);
    if (existing !== undefined) return existing;
    const index = createUserIndex(createSqliteDatabase());
    userIndexes.set(userId, index);
    return index;
  };

  const handle = createOrgHandler({
    serverName: "Acme Nora",
    publicOrigin: SERVER_ORIGIN,
    webAdmin: options.webAdmin === false ? null : {
      clerkPublishableKey: `pk_test_${btoa("clerk.example.com$")}`,
      tokenIssuer: SERVER_TOKEN_ISSUER,
      asset: async (path) => BUILT_FILES.has(path)
        ? new Response(`file:${path}`, { headers: { "Content-Type": path.endsWith(".html") ? "text/html" : "text/javascript" } })
        : new Response(null, { status: 404 })
    },
    billing: options.billing ?? null,
    plus: options.plus ?? null,
    accountPlans: options.accountPlans ?? null,
    verifier: createServerTokenVerifier({
      issuer: SERVER_TOKEN_ISSUER,
      audience: SERVER_ORIGIN,
      clock,
      fetchJwks: async () => ({ keys: [publicJwkFromPrivate(TEST_SERVER_TOKEN_KEY)] })
    }),
    rateLimiter: { allow: async () => true },
    orgs: (orgId): OrgHubPort => ({
      call: async (actor, operation) => orgCore(orgId).execute(actor, operation).result,
      memberRole: async (userId) => orgCore(orgId).memberRole(userId),
      previewInvite: async (codeHash) => orgCore(orgId).previewInvite(codeHash),
      // Node's Response cannot carry 101, so a successful hand-off to the org is reported as 200.
      connect: async () => new Response("connected", { status: 200 })
    }),
    users: (userId): UserHubPort => ({
      list: async () => userIndex(userId).list(),
      count: async () => userIndex(userId).count(),
      apply: async (updates) => userIndex(userId).apply(updates)
    }),
    ids,
    inviteCode: () => `code${String(++counter).padStart(28, "0")}`
  });

  const token: HttpHarness["token"] = (actor, audience = SERVER_ORIGIN) => {
    const issuedAt = Math.floor(NOW.getTime() / 1000);
    return signServerToken(TEST_SERVER_TOKEN_KEY, {
      iss: SERVER_TOKEN_ISSUER, sub: actor.userId, aud: audience, iat: issuedAt, exp: issuedAt + SERVER_TOKEN_LIMITS.lifetimeSeconds,
      typ: SERVER_TOKEN_TYPE, email: actor.email, emailVerified: actor.emailVerified, name: actor.name
    });
  };

  return {
    handle,
    token,
    async send(actor, method, path, body) {
      const headers = new Headers({ Authorization: `Bearer ${await token(actor)}` });
      const init: RequestInit = { method, headers };
      if (body !== undefined) {
        headers.set("Content-Type", "application/json");
        init.body = JSON.stringify(body);
      }
      const response = await handle(new Request(`${SERVER_ORIGIN}${path}`, init));
      const text = await response.text();
      return { status: response.status, json: text.length > 0 && text !== "connected" ? JSON.parse(text) : text };
    }
  };
}
