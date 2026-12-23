import assert from "node:assert/strict";
import test from "node:test";
import { createOrgServerClient } from "@shared/org-server/client";
import { OrgServerError } from "@shared/org-server/clientErrors";

const ORIGIN = "https://nora.acme.com";
const ORG_ID = "org_aaaaaaaaaaaaaaaaaaaa";
const signal = () => new AbortController().signal;

function client(respond: (request: Request) => Response | Promise<Response>) {
  const requests: Request[] = [];
  const invalidated: string[] = [];
  let next = 1;
  const instance = createOrgServerClient({
    origin: ORIGIN,
    tokens: { async token() { return `token-${next}`; }, invalidate(_audience, token) { invalidated.push(token); next += 1; } },
    fetch: async (input, init) => { const request = new Request(input, init); requests.push(request); return respond(request); }
  });
  return { instance, requests, invalidated };
}

test("actions send the server token and validated bodies, and responses are checked against the contract", async () => {
  const { instance, requests } = client(() => Response.json({ org: { id: ORG_ID, name: "Acme", role: "owner", joinedAt: "2026-12-11T10:00:00.000Z" } }, { status: 201 }));
  const result = await instance.run({ kind: "create-org", input: { name: "Acme" } }, signal());
  assert.equal(result.org.name, "Acme");
  const [request] = requests;
  assert.ok(request);
  assert.equal(request.method, "POST");
  assert.equal(request.url, `${ORIGIN}/v1/orgs`);
  assert.equal(request.headers.get("Authorization"), "Bearer token-1");
  assert.equal(request.headers.get("Origin"), null);
  assert.deepEqual(await request.json(), { name: "Acme" });
});

test("a refused token is dropped and the request retried once", async () => {
  const { instance, requests, invalidated } = client((request) => request.headers.get("Authorization") === "Bearer token-1"
    ? Response.json({ error: { code: "unauthenticated", message: "Sign in again." } }, { status: 401 })
    : Response.json({ orgs: [] }));
  assert.deepEqual(await instance.run({ kind: "list-orgs" }, signal()), { orgs: [] });
  assert.deepEqual(invalidated, ["token-1"]);
  assert.equal(requests.length, 2);

  const refused = client(() => Response.json({ error: { code: "unauthenticated", message: "Sign in again." } }, { status: 401 }));
  await assert.rejects(refused.instance.run({ kind: "list-orgs" }, signal()), (error: unknown) =>
    error instanceof OrgServerError && error.code === "unauthenticated");
  assert.equal(refused.requests.length, 2);
});

test("server errors keep their code; unexpected answers and unreachable servers do not", async () => {
  const forbidden = client(() => Response.json({ error: { code: "forbidden", message: "Only admins can invite." } }, { status: 403 }));
  await assert.rejects(forbidden.instance.run({ kind: "list-invites", orgId: ORG_ID }, signal()), (error: unknown) =>
    error instanceof OrgServerError && error.code === "forbidden" && error.message === "Only admins can invite.");

  const garbage = client(() => new Response("<html>Bad gateway</html>", { status: 502 }));
  await assert.rejects(garbage.instance.run({ kind: "list-orgs" }, signal()), (error: unknown) =>
    error instanceof OrgServerError && error.code === null && /did not answer like a Nora server/.test(error.message));

  const wrongShape = client(() => Response.json({ orgs: "nope" }));
  await assert.rejects(wrongShape.instance.run({ kind: "list-orgs" }, signal()), /does not understand/);

  const offline = client(() => { throw new TypeError("fetch failed"); });
  await assert.rejects(offline.instance.run({ kind: "list-orgs" }, signal()), /Could not reach nora\.acme\.com/);
});

test("discovery accepts Nora org servers this version can speak to", async () => {
  const discovery = { service: "nora-org-server", protocolVersion: 1, name: "Acme Nora", capabilities: ["orgs"] };
  const ok = client((request) => { assert.equal(request.headers.get("Authorization"), null); return Response.json(discovery); });
  assert.equal((await ok.instance.discover(signal())).name, "Acme Nora");
  const newer = client(() => Response.json({ ...discovery, protocolVersion: 99 }));
  await assert.rejects(newer.instance.discover(signal()), /newer version of Nora/);
  const other = client(() => Response.json({ hello: "world" }));
  await assert.rejects(other.instance.discover(signal()), /not a Nora organisation server/);
});
