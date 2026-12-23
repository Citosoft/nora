import { afterEach, describe, expect, it, vi } from "vitest";
import { createWebOrgClient } from "@/logic/orgClient";

const ORIGIN = "https://teams.withnora.run";
const ISSUER = "https://remote-api.withnora.run";
const signal = () => new AbortController().signal;

function stubNetwork(tokenStatus = 200): Request[] {
  const requests: Request[] = [];
  vi.stubGlobal("fetch", async (input: URL, init?: RequestInit) => {
    const request = new Request(input, init);
    requests.push(request);
    if (request.url.startsWith(ISSUER)) {
      return Response.json({ token: "server-token", expiresAt: new Date(Date.now() + 600_000).toISOString() }, { status: tokenStatus });
    }
    return Response.json({ orgs: [] });
  });
  return requests;
}

const client = (clerkToken: string | null = "clerk-token") =>
  createWebOrgClient(ORIGIN, ISSUER, { userId: "user_ada", sessionId: "sess_1", clerkToken: async () => clerkToken });

afterEach(() => vi.unstubAllGlobals());

describe("web org client", () => {
  it("sends the Clerk session only to the issuer and reuses the server token", async () => {
    const requests = stubNetwork();
    const org = client();
    await org.run({ kind: "list-orgs" }, signal());
    await org.run({ kind: "list-orgs" }, signal());
    expect(requests.map((request) => [request.url, request.headers.get("Authorization")])).toEqual([
      [`${ISSUER}/v1/server-tokens`, "Bearer clerk-token"],
      [`${ORIGIN}/v1/orgs`, "Bearer server-token"],
      [`${ORIGIN}/v1/orgs`, "Bearer server-token"]
    ]);
    expect(await requests[0]?.json()).toEqual({ audience: ORIGIN });
  });

  it("asks the user to sign in again when the session has ended", async () => {
    stubNetwork(401);
    await expect(client().run({ kind: "list-orgs" }, signal())).rejects.toMatchObject({ code: "unauthenticated" });
    await expect(client(null).run({ kind: "list-orgs" }, signal())).rejects.toMatchObject({ code: "unauthenticated" });
  });
});
