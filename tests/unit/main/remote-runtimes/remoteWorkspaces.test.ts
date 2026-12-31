import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, mkdtemp, realpath, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createAgentAccounts } from "@main/remote-access/agent-accounts/service";
import { createRemoteWorkspaces } from "@main/remote-access/workspace-setup/service";
import { connectedDesktop, remoteComputer, until } from "./remoteFixture";

const STUDIO = "studio-computer-01";
const SERVER = "server-computer-01";

test("workspaces are added and agents reached over the connection, except on a computer whose Nora is too old", { timeout: 20_000 }, async (t) => {
  const home = await realpath(await mkdtemp(path.join(os.tmpdir(), "nora-remote-add-")));
  t.after(() => rm(home, { recursive: true, force: true }));
  await mkdir(path.join(home, "app"));
  const [studio, server] = await Promise.all([remoteComputer(t, STUDIO, "Studio"), remoteComputer(t, SERVER, "Server")]);
  await server.stop();
  server.options.workspaces = createRemoteWorkspaces({ homeDirectory: home, nextId: randomUUID, addFolder: async (folder) => path.basename(folder),
    clone: async ({ parentDirectory }) => path.join(parentDirectory, "cloned") });
  server.options.agentAccounts = createAgentAccounts({ nextId: randomUUID, timeoutMs: 60_000, host: { environmentId: "local", canSignIn: () => true, signIn: async () => {},
    account: async () => ({ kind: "account", account: { state: "signed-in", method: "ChatGPT Pro", label: null }, loginMethods: [] }) } });
  await server.restart();
  const desktop = connectedDesktop(t, [studio, server]);
  desktop.service.start();
  await until(() => desktop.service.view().runtimes.length === 2 && desktop.service.view().runtimes.every(({ connection }) => connection.status === "online"), "both connections");
  const endpoint = (runtimeId: string) => { const found = desktop.service.endpoint(runtimeId); assert.ok(found); return found; };

  const folders = await endpoint(SERVER).workspaces({ kind: "browse", path: "~" });
  assert.ok(folders.kind === "folders");
  assert.deepEqual(folders.listing.entries.map(({ name }) => name), ["app"]);
  assert.deepEqual(await endpoint(SERVER).workspaces({ kind: "add", path: folders.listing.entries[0].path }), { kind: "added", workspaceId: "app" });
  await assert.rejects(endpoint(SERVER).workspaces({ kind: "add", path: path.join(home, "gone") }), /does not exist/);
  const codex = { kind: "read", providerKind: "codex", instanceId: "local" } as const;
  assert.deepEqual(await endpoint(SERVER).agentAccounts(codex), { kind: "account", account: { state: "signed-in", method: "ChatGPT Pro", label: null }, loginMethods: [], canSignIn: true });
  await assert.rejects(endpoint(STUDIO).agentAccounts(codex), /Update Nora on Studio/);
  await assert.rejects(endpoint(STUDIO).workspaces({ kind: "browse", path: "~" }), /Update Nora on Studio/);
});
