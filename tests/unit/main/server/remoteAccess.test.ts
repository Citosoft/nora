import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { createServerRemoteAccess } from "@main/server/remoteAccess";
import { createKeyFileCodecs } from "@main/server/keyFileCodec";
import { createRemoteAccessService } from "@main/remote-access/service";
import { createRemoteStateStore } from "@main/remote-access/store";
import type { RemoteAccessHostOptions } from "@main/types/remote-access/host.types";
import type { RemoteIdentity } from "@main/types/remote-access/auth.types";
import type { ServerLink, ServerOffer } from "@shared/types/remote-access/serverLink.types";
import type { ServerRemoteAccessOptions } from "@main/types/server/remoteAccess.types";

const unused = (): never => { throw new Error("unused"); };

/** The real coordinator and saved state, with the network parts replaced. */
async function fixture(t: TestContext) {
  const directory = await mkdtemp(join(tmpdir(), "nora-server-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const codec = createKeyFileCodecs(join(directory, "secret.key")).strict({ unavailable: "", locked: "", unreadable: "" });
  const tokens: string[] = [];
  const ports: (number | null)[] = [];
  let issuer: string | null = null;
  let permits: (identity: RemoteIdentity) => boolean = () => false;
  const openHost = (options: RemoteAccessHostOptions) => {
    issuer = options.issuer;
    return createRemoteAccessService({ environment: options.environment, control: options.control, session: options.session, onChanged: options.onChanged,
      store: createRemoteStateStore({ path: join(directory, "remote-access.json"), name: options.name, nextId: () => crypto.randomUUID(), codec }),
      connector: { async start({ token, onStatus }) { tokens.push(token); onStatus({ status: "connected" }); return { async stop() {} }; } },
      async startServer(port, allowed) { ports.push(port); permits = allowed; return { port: port ?? 1, async close() {} }; },
      activity: async () => [], close() {} });
  };
  const options = { directory, attachmentDirectory: directory, runtimeVersion: "1.0.0", name: "Build box", credentialCodec: codec, host: unused, inbox: unused,
    boot: unused, management: unused, routines: unused, providerUsage: unused } as unknown as ServerRemoteAccessOptions;
  return { directory, tokens, ports, open: () => createServerRemoteAccess(options, openHost), issuer: () => issuer,
    allows: (userId: string) => permits({ userId, sessionId: "phone", expiresAt: Date.now() + 60_000 }) };
}

const linkFor = (offer: ServerOffer, registeredAt = new Date().toISOString()): ServerLink => ({ protocol: 1, ownerId: "owner", issuer: "https://clerk.example.com", role: { id: "developer" },
  registration: { connectorToken: "tunnel credential", runtime: { installationId: offer.installationId, name: "Build box", environment: "server",
    hostname: "box.remote.example.com", tunnelId: "tunnel", registeredAt } } });

test("a linked server connects with its own credential, and again after a restart", async (t) => {
  const { open, tokens, ports, issuer, allows, directory } = await fixture(t);
  const server = open();
  await server.start();
  assert.equal(server.view(), null);
  const offer = await server.offer();
  assert.deepEqual(await server.offer(), offer);
  // Long enough ago that a desktop would register again, which a server cannot do.
  await server.link(linkFor(offer, "2020-01-01T00:00:00.000Z"));
  assert.equal(server.view()?.status.status, "connected");
  assert.equal(issuer(), "https://clerk.example.com");
  assert.ok(allows("owner"));
  assert.ok(!allows("someone-else"));
  assert.ok(!(await readFile(join(directory, "remote-access.json"), "utf8")).includes("tunnel credential"));
  await server.shutdown();

  const restarted = open();
  await restarted.start();
  assert.equal(restarted.view()?.status.status, "connected");
  assert.deepEqual(tokens, ["tunnel credential", "tunnel credential"]);
  assert.deepEqual(ports, [offer.port, offer.port]);
  await restarted.shutdown();
});

test("a server belongs to one account until it is unlinked", async (t) => {
  const { open, allows } = await fixture(t);
  const server = open();
  const offer = await server.offer();
  await assert.rejects(server.link(linkFor({ ...offer, installationId: "another-installation" })), /another server/);
  assert.equal((await server.describe()).ownerId, null);
  await server.link(linkFor(offer));
  await assert.rejects(server.offer(), /already linked/);
  // A linked server is the one a desktop updates, so it still says which it is, and whose.
  assert.deepEqual(await server.describe(), { installationId: offer.installationId, name: offer.name, ownerId: "owner" });
  await assert.rejects(server.link(linkFor(offer)), /already linked/);
  await server.unlink();
  assert.equal(server.view(), null);
  assert.ok(!allows("owner"));
  const restarted = open();
  await restarted.start();
  assert.equal(restarted.view(), null);
  assert.equal((await restarted.offer()).installationId, offer.installationId);
});
