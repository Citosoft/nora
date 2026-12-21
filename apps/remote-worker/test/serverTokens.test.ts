import { SERVER_TOKEN_ISSUER, SERVER_TOKEN_JWKS_PATH, SERVER_TOKEN_ROUTE } from "@shared/org-server/constants";
import { verifyServerToken } from "@shared/org-server/serverTokenCodec";
import { issueServerTokenResponseSchema, serverTokenJwksSchema } from "@shared/org-server/serverTokens";
import { directoryErrorSchema } from "@shared/remote-access/directory";
import { describe, expect, it } from "vitest";
import { apiRequest, createHarness, TOKENS, USER_A, USER_B, WEB_ORIGIN } from "./fakes/harness";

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
