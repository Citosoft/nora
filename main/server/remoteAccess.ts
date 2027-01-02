import { randomUUID } from "node:crypto";
import { readFile, rename, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import path from "node:path";
import { isNodeError } from "@main/nodeErrors";
import { createRemoteAccessHost, remoteStatePath } from "@main/remote-access/host";
import { createRemoteStateStore } from "@main/remote-access/store";
import type { RemoteAccessService } from "@main/types/remote-access/service.types";
import type { RemoteCoordinatorOptions } from "@main/types/remote-access/coordinator.types";
import type { ServerIdentity } from "@shared/types/remote-access/serverLink.types";
import type { ServerRemoteAccess, ServerRemoteAccessOptions } from "@main/types/server/remoteAccess.types";
import { SERVER_LINK_PROTOCOL, serverIdentitySchema } from "@shared/remote-access/serverLink";

/** The owner's devices are checked by their own sign-in; this only names whose computer it is. */
const SERVER_SESSION = "server";

const relink = async (): Promise<never> => { throw new Error("This server's connection is no longer valid. Unlink it, then link it again from a desktop."); };
/** A server holds no account sign-in, so everything about its registration is done from a signed-in device. */
const control: RemoteCoordinatorOptions["control"] = { provision: relink, rotate: relink, rename: relink, remove: relink, sendPush: relink };

async function freePort(): Promise<number> {
  const probe = createServer();
  return new Promise((resolve, reject) => {
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const address = probe.address();
      probe.close(() => address && typeof address === "object" ? resolve(address.port) : reject(new Error("No free port was found.")));
    });
  });
}

export function createServerRemoteAccess(options: ServerRemoteAccessOptions, openHost = createRemoteAccessHost): ServerRemoteAccess {
  const identityPath = path.join(options.directory, "server-owner.json");
  const store = createRemoteStateStore({ path: remoteStatePath(options.directory), name: options.name, nextId: randomUUID, codec: options.credentialCodec });
  let service: RemoteAccessService | null = null;
  let queue: Promise<unknown> = Promise.resolve();
  const serial = <T>(work: () => Promise<T>): Promise<T> => { const job = queue.then(work); queue = job.catch(() => undefined); return job; };

  const readIdentity = async (): Promise<ServerIdentity | null> => {
    try { return serverIdentitySchema.parse(JSON.parse(await readFile(identityPath, "utf8"))); }
    catch (error) { if (isNodeError(error) && error.code === "ENOENT") return null; throw error; }
  };
  const writeIdentity = async (identity: ServerIdentity): Promise<void> => {
    const temporary = `${identityPath}.${randomUUID()}.tmp`;
    try { await writeFile(temporary, JSON.stringify(identity), { mode: 0o600, flag: "wx" }); await rename(temporary, identityPath); }
    finally { await rm(temporary, { force: true }); }
  };
  const close = async (): Promise<void> => { const previous = service; service = null; await previous?.shutdown(); };
  const open = async ({ ownerId, issuer }: ServerIdentity): Promise<void> => {
    service = openHost({ ...options, environment: "server", issuer, control, onChanged() {},
      session: () => ({ userId: ownerId, sessionId: SERVER_SESSION }) });
    await service.start();
  };

  return {
    start: () => serial(async () => {
      try { const identity = await readIdentity(); if (identity) await open(identity); }
      catch (error) { console.error("Remote access could not start:", error instanceof Error ? error.message : error); }
    }),
    view: () => service?.view() ?? null,
    describe: () => serial(async () => {
      const { installationId, name } = await store.load();
      return { installationId, name, ownerId: (await readIdentity())?.ownerId ?? null };
    }),
    offer: () => serial(async () => {
      if (await readIdentity()) throw new Error("This server is already linked. Unlink it first.");
      const state = await store.load();
      // Saved before it is offered, because the tunnel is registered against exactly this ID and port.
      state.port ??= await freePort();
      await store.save(state);
      return { protocol: SERVER_LINK_PROTOCOL, installationId: state.installationId, name: state.name, port: state.port, runtimeVersion: options.runtimeVersion };
    }),
    link: ({ ownerId, issuer, registration }) => serial(async () => {
      if (await readIdentity()) throw new Error("This server is already linked. Unlink it first.");
      const state = await store.load();
      if (registration.runtime.installationId !== state.installationId) throw new Error("This link was made for another server.");
      await store.save({ ...state, enabled: true, ownerId, name: registration.runtime.name, runtime: registration.runtime,
        connectorSecret: store.encrypt(registration.connectorToken), revokedSessions: [] });
      const identity = { ownerId, issuer };
      await writeIdentity(identity);
      await open(identity);
    }),
    unlink: () => serial(async () => {
      await close();
      // The identity goes first: without an owner nothing connects, whatever happens next.
      await rm(identityPath, { force: true });
      await store.save({ ...await store.load(), enabled: false, ownerId: null, runtime: null, connectorSecret: null, port: null, revokedSessions: [] });
    }),
    shutdown: () => serial(close)
  };
}
