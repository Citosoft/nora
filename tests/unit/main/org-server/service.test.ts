import assert from "node:assert/strict";
import test from "node:test";
import { createOrganizationService } from "@main/org-server/service";
import { OrgServerError } from "@shared/org-server/clientErrors";
import { NORA_CLOUD_ORG_SERVER_URL } from "@shared/org-server/constants";
import { parseOrgActionResult } from "@shared/org-server/actions";
import type { OrgAction, OrgActionKind } from "@shared/types/org-server/actions.types";
import type { OrganizationEvent, OrganizationView } from "@shared/types/org-server/gateway.types";
import type { OrgSummary } from "@shared/types/org-server/organizations.types";
import type { OrgEventStreamOptions } from "@main/types/org-server/orgServer.types";
import type { OrgServerState } from "@main/types/org-server/service.types";
import { flush } from "./fakes";

const SELF_HOSTED = "https://nora.acme.com";
const ORG_A = "org_aaaaaaaaaaaaaaaaaaaa";
const ORG_B = "org_bbbbbbbbbbbbbbbbbbbb";
const CODE = "c".repeat(32);
const summary = (id: string, name: string): OrgSummary => ({ id, name, role: "member", joinedAt: "2026-12-11T10:00:00.000Z" });

function harness(saved: OrgServerState = { version: 1, servers: [], activeOrg: null }, cloudServer?: { origin: string; name: string }) {
  const cloudOrigin = cloudServer?.origin ?? NORA_CLOUD_ORG_SERVER_URL;
  let session: { userId: string; sessionId: string } | null = { userId: "user_ada", sessionId: "sess_1" };
  let state = saved;
  const orgs = new Map<string, OrgSummary[]>([[cloudOrigin, [summary(ORG_A, "Acme")]], [SELF_HOSTED, []]]);
  const calls: string[] = [];
  const streams = new Map<string, Pick<OrgEventStreamOptions, "onEvent" | "onEnded"> & { closed: boolean }>();
  const views: OrganizationView[] = [];
  const events: OrganizationEvent[] = [];
  let tokensCleared = 0;
  /** Plain responses; the fake client validates them against the shared contract like the real one. */
  const respond = (origin: string, action: OrgAction): object => {
    switch (action.kind) {
      case "list-orgs": return { orgs: orgs.get(origin) ?? [] };
      case "accept-invite": {
        const joined = summary(action.orgId, "Joined");
        orgs.set(origin, [...(orgs.get(origin) ?? []), joined]);
        return { org: joined };
      }
      case "list-invites": throw new OrgServerError("forbidden", "Only admins can see invites.");
      default: throw new Error(`unexpected ${action.kind}`);
    }
  };
  const service = createOrganizationService({
    store: { async load() { return state; }, async save(next) { state = next; } },
    ...(cloudServer ? { cloudServer } : {}),
    session: () => session,
    tokens: { async token() { return "t"; }, invalidate() {}, clear() { tokensCleared += 1; } },
    client: (origin) => ({
      origin,
      async discover() {
        if (origin !== SELF_HOSTED) throw new OrgServerError(null, "not a Nora organisation server");
        return { service: "nora-org-server", protocolVersion: 1, name: "Acme Nora", capabilities: ["orgs", "web-admin"] };
      },
      async run<K extends OrgActionKind>(action: Extract<OrgAction, { kind: K }>) {
        calls.push(`${origin} ${action.kind}`);
        const result = parseOrgActionResult(action.kind, respond(origin, action));
        if (result === null) throw new Error(`fake response for ${action.kind} breaks the contract`);
        return result;
      }
    }),
    stream: (origin, orgId, callbacks) => {
      const entry = { ...callbacks, closed: false };
      streams.set(`${origin} ${orgId}`, entry);
      return { close: () => { entry.closed = true; } };
    },
    onChanged: (view) => views.push(view),
    onEvent: (event) => events.push(event)
  });
  return {
    service, calls, streams, views, events, orgs,
    state: () => state,
    tokensCleared: () => tokensCleared,
    signIn(next: boolean) { session = next ? { userId: "user_ada", sessionId: "sess_2" } : null; },
    open: () => [...streams.entries()].filter(([, entry]) => !entry.closed).map(([key]) => key)
  };
}

test("lists Nora Cloud orgs at start and keeps one live stream per org", async () => {
  const h = harness();
  await h.service.start();
  const [cloud] = h.service.view().servers;
  assert.equal(cloud?.isNoraCloud, true);
  assert.equal(cloud?.status, "ready");
  assert.deepEqual(cloud?.orgs.map((org) => org.id), [ORG_A]);
  assert.deepEqual(h.open(), [`${NORA_CLOUD_ORG_SERVER_URL} ${ORG_A}`]);
});

test("forwards live events and refetches the org list when an org changes or the member is removed", async () => {
  const h = harness();
  await h.service.start();
  const stream = h.streams.get(`${NORA_CLOUD_ORG_SERVER_URL} ${ORG_A}`);
  assert.ok(stream);
  stream.onEvent({ type: "org-changed" });
  assert.deepEqual(h.events, [{ server: NORA_CLOUD_ORG_SERVER_URL, orgId: ORG_A, event: { type: "org-changed" } }]);
  await flush();
  assert.equal(h.calls.filter((call) => call.endsWith("list-orgs")).length, 2);

  h.orgs.set(NORA_CLOUD_ORG_SERVER_URL, []);
  stream.onEnded();
  await flush();
  assert.deepEqual(h.service.view().servers[0]?.orgs, []);
  assert.deepEqual(h.open(), []);
});

test("accepting an invite link from a new server adds the server, joins and streams the org", async () => {
  const h = harness();
  await h.service.start();
  assert.equal(h.service.openInvite("https://example.com/not-an-invite"), false);
  assert.equal(h.service.openInvite(`nora://join/${ORG_B}/${CODE}?server=${encodeURIComponent(SELF_HOSTED)}`), true);
  assert.deepEqual(h.service.view().pendingInvite, { server: SELF_HOSTED, orgId: ORG_B, code: CODE });
  const view = await h.service.acceptInvite();
  assert.equal(view.pendingInvite, null);
  const server = view.servers.find((entry) => entry.origin === SELF_HOSTED);
  assert.equal(server?.name, "Acme Nora");
  assert.deepEqual(server?.orgs.map((org) => org.id), [ORG_B]);
  assert.deepEqual(h.state().servers, [{ origin: SELF_HOSTED, name: "Acme Nora" }]);
  assert.ok(h.open().includes(`${SELF_HOSTED} ${ORG_B}`));
});

test("adding servers checks discovery and accepts addresses as people type them", async () => {
  const h = harness();
  await h.service.start();
  await assert.rejects(h.service.addServer("not a url at all"), /Enter a server address/);
  await assert.rejects(h.service.addServer("https://example.com"), /not a Nora organisation server/);
  const view = await h.service.addServer("nora.acme.com/");
  assert.equal(view.servers.find((server) => server.origin === SELF_HOSTED)?.hasWebAdmin, true);
  await assert.rejects(h.service.removeServer(NORA_CLOUD_ORG_SERVER_URL), /cannot be removed/);
  await h.service.removeServer(SELF_HOSTED);
  assert.deepEqual(h.state().servers, []);
});

test("learns at start which saved servers have a web admin, and still lists orgs from one that cannot say", async () => {
  const h = harness();
  await h.service.start();
  await h.service.addServer(SELF_HOSTED);
  const restarted = harness(h.state());
  await restarted.service.start();
  const [cloud, saved] = restarted.service.view().servers;
  assert.equal(cloud?.hasWebAdmin, false);
  assert.equal(cloud?.status, "ready");
  assert.equal(saved?.hasWebAdmin, true);
});

test("runs actions only on known servers and keeps server refusals typed", async () => {
  const h = harness();
  await h.service.start();
  assert.deepEqual(await h.service.run(SELF_HOSTED, { kind: "list-orgs" }),
    { ok: false, code: "not-found", message: "Add this server before using its organisations." });
  assert.deepEqual(await h.service.run(NORA_CLOUD_ORG_SERVER_URL, { kind: "list-invites", orgId: ORG_A }),
    { ok: false, code: "forbidden", message: "Only admins can see invites." });
});

test("signing out closes every stream; signing in again starts fresh", async () => {
  const h = harness({ version: 1, servers: [{ origin: SELF_HOSTED, name: "Acme Nora" }], activeOrg: null });
  await h.service.start();
  assert.equal(h.open().length, 1);
  h.signIn(false);
  h.service.sessionChanged();
  await flush();
  assert.equal(h.tokensCleared(), 1);
  assert.deepEqual(h.open(), []);
  assert.ok(h.service.view().servers.every((server) => server.status === "signed-out" && server.orgs.length === 0));
  h.signIn(true);
  h.service.sessionChanged();
  await flush(); await flush();
  assert.deepEqual(h.open(), [`${NORA_CLOUD_ORG_SERVER_URL} ${ORG_A}`]);
});

test("uses a configured dev cloud server as the built-in non-removable server", async () => {
  const devCloud = { origin: "https://teams-dev.withnora.run", name: "Nora Cloud (Dev)" };
  const h = harness({ version: 1, servers: [], activeOrg: null }, devCloud);
  await h.service.start();
  assert.equal(h.service.view().servers[0]?.origin, devCloud.origin);
  assert.equal(h.service.view().servers[0]?.name, devCloud.name);
  assert.equal(h.service.view().servers[0]?.isNoraCloud, true);
  await assert.rejects(h.service.removeServer(devCloud.origin), /cannot be removed/);
  await h.service.addServer("nora.acme.com");
  assert.deepEqual(h.state().servers, [{ origin: SELF_HOSTED, name: "Acme Nora" }]);
});

test("the active org defaults to the first org, follows a saved choice and falls back when it is gone", async () => {
  const cloud = { server: NORA_CLOUD_ORG_SERVER_URL, orgId: ORG_A };
  const chosen = { server: SELF_HOSTED, orgId: ORG_B };
  const h = harness({ version: 1, servers: [{ origin: SELF_HOSTED, name: "Acme Nora" }], activeOrg: chosen });
  h.orgs.set(SELF_HOSTED, [summary(ORG_B, "Beta")]);
  await h.service.start();
  assert.deepEqual(h.service.view().activeOrg, chosen);

  const cleared = await h.service.selectOrg(null);
  assert.deepEqual(cleared.activeOrg, cloud);
  assert.equal(h.state().activeOrg, null);

  const picked = await h.service.selectOrg(chosen);
  assert.deepEqual(picked.activeOrg, chosen);
  assert.deepEqual(h.state().activeOrg, chosen);
  assert.deepEqual(h.views.at(-1)?.activeOrg, chosen);

  h.orgs.set(SELF_HOSTED, []);
  const afterLeaving = await h.service.refresh();
  assert.deepEqual(afterLeaving.activeOrg, cloud);
});

test("a saved choice survives sign-out and applies again once its org is listed", async () => {
  const chosen = { server: SELF_HOSTED, orgId: ORG_B };
  const h = harness({ version: 1, servers: [{ origin: SELF_HOSTED, name: "Acme Nora" }], activeOrg: chosen });
  h.orgs.set(SELF_HOSTED, [summary(ORG_B, "Beta")]);
  await h.service.start();
  h.signIn(false);
  h.service.sessionChanged();
  assert.equal(h.service.view().activeOrg, null);
  h.signIn(true);
  const view = await h.service.refresh();
  assert.deepEqual(view.activeOrg, chosen);
});
