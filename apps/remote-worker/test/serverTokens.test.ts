import { SERVER_TOKEN_ISSUER, SERVER_TOKEN_JWKS_PATH, SERVER_TOKEN_ROUTE } from "@shared/org-server/constants";
import { verifyServerToken } from "@shared/org-server/serverTokenCodec";
import { issueServerTokenResponseSchema, serverTokenJwksSchema } from "@shared/org-server/serverTokens";
import { directoryErrorSchema } from "@shared/remote-access/directory";
import { describe, expect, it } from "vitest";
import { ADMIN_ORIGIN, apiRequest, createHarness, TOKENS, USER_A, USER_B, WEB_ORIGIN } from "./fakes/harness";

const SERVER = "https://nora.acme.com";
/** The harness clock's start, when tokens are issued. */
const ISSUED_AT = new Date("2026-11-16T10:00:00.000Z");

async function errorCode(response: Response): Promise<string> {
  return directoryErrorSchema.parse(await response.json()).error.code;
}

async function issue(audience: string, token: string = TOKENS.userA) {
  const h = createHarness();
  const response = await h.handle(apiRequest("POST", SERVER_TOKEN_ROUTE, { token, body: { audience } }));
  return { h, response };
}

async function publicKeys() {
  const h = createHarness();
  const response = await h.handle(apiRequest("GET", SERVER_TOKEN_JWKS_PATH, { token: null }));
  return serverTokenJwksSchema.parse(await response.json()).keys;
}

describe("server tokens", () => {
  it("issues a token bound to the requested server that verifies with the published keys", async () => {
    const { response } = await issue(SERVER);
    expect(response.status).toBe(200);
    const body = issueServerTokenResponseSchema.parse(await response.json());
    const result = await verifyServerToken(body.token, { keys: await publicKeys(), issuer: SERVER_TOKEN_ISSUER, audience: SERVER, now: ISSUED_AT });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.claims.sub).toBe(USER_A);
    expect(result.claims.email).toBe("ada@acme.com");
    expect(result.claims.emailVerified).toBe(true);
    expect(result.claims.name).toBe("Ada Lovelace");
  });

  it("is rejected by any other server", async () => {
    const { response } = await issue(SERVER);
    const { token } = issueServerTokenResponseSchema.parse(await response.json());
    const result = await verifyServerToken(token, { keys: await publicKeys(), issuer: SERVER_TOKEN_ISSUER,
      audience: "https://teams.withnora.run", now: ISSUED_AT });
    expect(result).toEqual({ ok: false, reason: "wrong-audience" });
  });

  it("withholds unverified email addresses", async () => {
    const { response } = await issue(SERVER, TOKENS.userB);
    const { token } = issueServerTokenResponseSchema.parse(await response.json());
    const result = await verifyServerToken(token, { keys: await publicKeys(), issuer: SERVER_TOKEN_ISSUER, audience: SERVER, now: ISSUED_AT });
    expect(result.ok && result.claims.sub === USER_B && result.claims.email === null && !result.claims.emailVerified).toBe(true);
  });

  it("accepts loopback servers for local development but refuses plain http and paths", async () => {
    expect((await issue("http://localhost:8787")).response.status).toBe(200);
    expect(await errorCode((await issue("http://nora.acme.com")).response)).toBe("invalid");
    expect(await errorCode((await issue("https://nora.acme.com/v1")).response)).toBe("invalid");
  });

  it("refuses browsers and unauthenticated callers", async () => {
    const h = createHarness();
    const browser = await h.handle(apiRequest("POST", SERVER_TOKEN_ROUTE, { body: { audience: SERVER }, origin: WEB_ORIGIN }));
    expect(await errorCode(browser)).toBe("forbidden");
    const anonymous = await h.handle(apiRequest("POST", SERVER_TOKEN_ROUTE, { token: null, body: { audience: SERVER } }));
    expect(await errorCode(anonymous)).toBe("unauthenticated");
  });

  it("gives an org web admin a short-lived token for its own server only", async () => {
    const h = createHarness();
    const ask = (audience: string, options: { origin?: string; token?: string }) =>
      h.handle(apiRequest("POST", SERVER_TOKEN_ROUTE, { body: { audience }, ...options }));

    const own = await ask(ADMIN_ORIGIN, { origin: ADMIN_ORIGIN, token: TOKENS.userAOnAdmin });
    expect(own.status).toBe(200);
    expect(own.headers.get("Access-Control-Allow-Origin")).toBe(ADMIN_ORIGIN);
    const { expiresAt } = issueServerTokenResponseSchema.parse(await own.json());
    expect(Date.parse(expiresAt) - ISSUED_AT.getTime()).toBe(10 * 60 * 1000);

    expect(await errorCode(await ask(SERVER, { origin: ADMIN_ORIGIN, token: TOKENS.userAOnAdmin }))).toBe("forbidden");
    // Dropping the Origin header does not lift the limits on a session created there.
    expect(await errorCode(await ask(SERVER, { token: TOKENS.userAOnAdmin }))).toBe("forbidden");
  });

  it("keeps org web admin pages and their sessions away from every other route", async () => {
    const h = createHarness();
    const page = await h.handle(apiRequest("GET", "/v1/runtimes", { origin: ADMIN_ORIGIN, token: TOKENS.userAOnAdmin }));
    expect(await errorCode(page)).toBe("forbidden");
    expect(page.headers.get("Access-Control-Allow-Origin")).toBeNull();
    expect(await errorCode(await h.handle(apiRequest("GET", "/v1/runtimes", { token: TOKENS.userAOnAdmin })))).toBe("forbidden");
  });

  it("answers preflights only for pages allowed on that route", async () => {
    const h = createHarness();
    const preflight = async (path: string, origin: string) =>
      (await h.handle(apiRequest("OPTIONS", path, { token: null, origin }))).headers.get("Access-Control-Allow-Origin");
    expect(await preflight(SERVER_TOKEN_ROUTE, ADMIN_ORIGIN)).toBe(ADMIN_ORIGIN);
    expect(await preflight(SERVER_TOKEN_ROUTE, WEB_ORIGIN)).toBeNull();
    expect(await preflight("/v1/runtimes", ADMIN_ORIGIN)).toBeNull();
  });

  it("serves no keys and issues no tokens when signing is not configured", async () => {
    const h = createHarness({ signingKeyConfigured: false });
    expect((await h.handle(apiRequest("GET", SERVER_TOKEN_JWKS_PATH, { token: null }))).status).toBe(404);
    const response = await h.handle(apiRequest("POST", SERVER_TOKEN_ROUTE, { body: { audience: SERVER } }));
    expect(await errorCode(response)).toBe("internal");
  });

  it("reports expired tokens", async () => {
    const { response } = await issue(SERVER);
    const { token } = issueServerTokenResponseSchema.parse(await response.json());
    const later = new Date(ISSUED_AT.getTime() + 7 * 60 * 60 * 1000);
    expect(await verifyServerToken(token, { keys: await publicKeys(), issuer: SERVER_TOKEN_ISSUER, audience: SERVER, now: later }))
      .toEqual({ ok: false, reason: "expired" });
  });

  it("signs tokens with a configured issuer so dev tokens cannot verify against production", async () => {
    const devIssuer = "https://remote-api-dev.withnora.run";
    const h = createHarness({ serverTokenIssuer: devIssuer });
    const response = await h.handle(apiRequest("POST", SERVER_TOKEN_ROUTE, { body: { audience: SERVER } }));
    expect(response.status).toBe(200);
    const { token } = issueServerTokenResponseSchema.parse(await response.json());
    const keys = await publicKeys();
    expect((await verifyServerToken(token, { keys, issuer: devIssuer, audience: SERVER, now: ISSUED_AT })).ok).toBe(true);
    expect(await verifyServerToken(token, { keys, issuer: SERVER_TOKEN_ISSUER, audience: SERVER, now: ISSUED_AT }))
      .toEqual({ ok: false, reason: "wrong-issuer" });
  });
});
