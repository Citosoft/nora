import assert from "node:assert/strict";
import test from "node:test";
import { createServerLinker } from "@main/remote-runtimes/linkServer";
import { ServerNotInstalledError, sshExitError } from "@main/remote-runtimes/server-setup/sshCommand";
import { serverLinkSchema } from "@shared/remote-access/serverLink";
import { sshServerTargetSchema } from "@shared/remote-access/remoteRuntimes";
import type { ProvisionRuntimeRequest } from "@shared/types/remote-access/directory.types";

const offer = { protocol: 1, installationId: "server-installation-1", name: "Build box", port: 41000, runtimeVersion: "1.0.0" };
const session = { userId: "owner", sessionId: "desktop-session" };
const target = { destination: "owner@example.com", port: null };

function fixture(answers: string[]) {
  const written: string[] = [];
  const provisioned: ProvisionRuntimeRequest[] = [];
  const removed: string[] = [];
  let closed = 0;
  const link = createServerLinker({ issuer: () => "https://clerk.example.com", role: () => ({ id: "developer" }),
    open: () => ({ async readLine() { const line = answers.shift(); if (!line) throw new Error("The server went away."); return line; },
      writeLine: (line) => { written.push(line); }, close: () => { closed++; } }),
    control: { async provision(_session, input) {
      provisioned.push(input);
      return { connectorToken: "tunnel credential", runtime: { installationId: input.installationId, name: input.name, environment: input.environment,
        hostname: "box.remote.example.com", tunnelId: "tunnel", registeredAt: "2026-12-24T00:00:00.000Z" } };
    }, async remove(_session, id) { removed.push(id); } } });
  return { written, provisioned, removed, closed: () => closed, run: () => link(session, target, new AbortController().signal) };
}

test("linking registers the server it was offered and sends only that server's connection", async () => {
  const { run, written, provisioned, removed, closed } = fixture([JSON.stringify(offer), JSON.stringify({ linked: true })]);
  await run();
  assert.deepEqual(provisioned, [{ installationId: offer.installationId, name: offer.name, environment: "server", port: offer.port }]);
  assert.equal(written.length, 1);
  const sent = serverLinkSchema.parse(JSON.parse(written[0]));
  assert.equal(sent.ownerId, "owner");
  assert.equal(sent.registration.connectorToken, "tunnel credential");
  assert.ok(!written[0].includes(session.sessionId));
  assert.deepEqual(removed, []);
  assert.equal(closed(), 1);
});

test("a server that does not finish linking is taken off the account again", async () => {
  const { run, removed, closed } = fixture([JSON.stringify(offer)]);
  await assert.rejects(run(), /went away/);
  assert.deepEqual(removed, [offer.installationId]);
  assert.equal(closed(), 1);
});

test("an answer that is not Nora's registers nothing", async () => {
  const { run, provisioned } = fixture(["Welcome to Debian"]);
  await assert.rejects(run(), /Update Nora on both/);
  assert.deepEqual(provisioned, []);
});

test("an SSH address can never be read as an option", () => {
  for (const destination of ["-oProxyCommand=touch /tmp/x", "host name", "host;id", ""]) assert.equal(sshServerTargetSchema.safeParse({ destination, port: null }).success, false);
  for (const destination of ["dev", "owner@example.com", "10.0.0.4"]) assert.ok(sshServerTargetSchema.safeParse({ destination, port: 22 }).success);
});

test("ended connections say what went wrong", () => {
  assert.ok(sshExitError("box", 127, "sh: not found") instanceof ServerNotInstalledError);
  assert.match(sshExitError("box", 255, "noise\nPermission denied (publickey).").message, /over SSH: Permission denied/);
  assert.equal(sshExitError("box", 1, "This server is already linked. Unlink it first.\n").message, "This server is already linked. Unlink it first.");
  assert.equal(sshExitError("box", 1, "nora-server: curl is needed on the server.\n").message, "curl is needed on the server.");
  assert.equal(sshExitError("box", 2, "tar: install.sh: Not found in archive\ntar: Exiting with failure status due to previous errors\n").message, "tar: install.sh: Not found in archive");
});
