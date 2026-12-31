import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createServerAddresses } from "@main/remote-runtimes/server-setup/addresses";
import { createServerInstaller, installCommand } from "@main/remote-runtimes/server-setup/install";
import { createServerSetup } from "@main/remote-runtimes/server-setup/setup";
import { ServerNotInstalledError } from "@main/remote-runtimes/server-setup/sshCommand";
import { serverUpdate } from "@main/remote-runtimes/server-setup/update";
import type { ServerSetupPorts } from "@main/types/remote-runtimes/serverSetup.types";
import type { RuntimeSessionSnapshot } from "@shared/types/remote-access/client/runtimeSession.types";
import type { SshServerTarget } from "@shared/types/remote-access/remoteRuntimes.types";
import { directoryEntry } from "./remoteFixture";

const SERVER = "server-installation-1";
const target = { destination: "owner@example.com", port: null };
const account = { userId: "owner", sessionId: "desktop-session" };
const live = new AbortController().signal;

function fixture(ports: Partial<ServerSetupPorts> = {}, listed = false) {
  const calls: string[] = [];
  const steps: (string | null)[] = [];
  const saved = new Map<string, SshServerTarget>();
  const setup = createServerSetup({
    async link() { calls.push("link"); return SERVER; },
    async describe() { return { installationId: SERVER, name: "Build box", ownerId: null }; },
    async unlink() { calls.push("unlink"); },
    async uninstall() { calls.push("uninstall"); },
    isListed: () => listed,
    async install(_target, onStep) { calls.push("install"); onStep("Installing dependencies"); return { note: null }; },
    addresses: { get: (id) => saved.get(id) ?? null, async set(id, next) { saved.set(id, next); } },
    onChanged: () => steps.push(setup.step()), ...ports
  });
  return { setup, calls, steps, saved };
}

test("a server without Nora is installed only once the user agreed", async () => {
  let installed = false;
  const { setup, saved, steps } = fixture({
    async describe() { if (!installed) throw new ServerNotInstalledError("Nora is not installed."); return { installationId: SERVER, name: "Build box", ownerId: null }; },
    async install(_target, onStep) { installed = true; onStep("Installing dependencies"); return { note: "Turn on lingering" }; }
  });
  assert.deepEqual(await setup.run(account, { kind: "add", target, install: false }, live), { status: "not-installed" });
  assert.equal(installed, false);
  assert.deepEqual(await setup.run(account, { kind: "add", target, install: true }, live), { status: "done", runtimeId: SERVER, note: "Turn on lingering" });
  assert.deepEqual(saved.get(SERVER), target);
  assert.ok(steps.includes("Installing dependencies"));
  assert.equal(setup.step(), null);
});

test("an update goes only to the server it is meant for", async () => {
  const { setup, calls, saved } = fixture();
  await assert.rejects(setup.run(account, { kind: "update", runtimeId: "server-installation-2", target }, live), /different server, Build box/);
  assert.deepEqual(calls, []);
  assert.deepEqual(await setup.run(account, { kind: "update", runtimeId: SERVER, target }, live), { status: "done", runtimeId: SERVER, note: null });
  assert.deepEqual(calls, ["install"]);
  assert.deepEqual(saved.get(SERVER), target);
});

test("a server this account removed can be added again, and nobody else's is taken over", async () => {
  const ownedBy = (ownerId: string) => ({ describe: async () => ({ installationId: SERVER, name: "Build box", ownerId }) });
  const removed = fixture(ownedBy("owner"));
  assert.deepEqual(await removed.setup.run(account, { kind: "add", target, install: false }, live), { status: "done", runtimeId: SERVER, note: null });
  assert.deepEqual(removed.calls, ["unlink", "link"]);
  const other = fixture(ownedBy("someone-else"));
  await assert.rejects(other.setup.run(account, { kind: "add", target, install: false }, live), /another Nora account/);
  const present = fixture(ownedBy("owner"), true);
  await assert.rejects(present.setup.run(account, { kind: "add", target, install: false }, live), /already on your account/);
  assert.deepEqual([...other.calls, ...present.calls], []);
});

test("removing a server unlinks only that server, and never fails", async () => {
  const { setup, calls, saved } = fixture();
  await setup.release(SERVER, live);
  assert.deepEqual(calls, [], "its address is not known here");
  saved.set("server-installation-2", target);
  await setup.release("server-installation-2", live);
  assert.deepEqual(calls, [], "another server answers at that address");
  saved.set(SERVER, target);
  await setup.release(SERVER, live);
  assert.deepEqual(calls, ["unlink"]);
  const unreachable = fixture({ describe: async () => { throw new Error("no answer"); } });
  unreachable.saved.set(SERVER, target);
  await unreachable.setup.release(SERVER, live);
});

test("Nora is uninstalled only from the server that was chosen, and a failure is reported", async () => {
  const { setup, calls, saved } = fixture();
  await assert.rejects(setup.uninstall(SERVER, live), /does not know the server's SSH address/);
  saved.set("server-installation-2", target);
  await assert.rejects(setup.uninstall("server-installation-2", live), /different server/);
  assert.deepEqual(calls, []);
  saved.set(SERVER, target);
  await setup.uninstall(SERVER, live);
  assert.deepEqual(calls, ["uninstall"]);
});

test("one server is set up at a time, and cancelling frees it for the next", async () => {
  const { setup } = fixture({ install: (_target, _onStep, signal) => new Promise((_resolve, reject) => { signal.addEventListener("abort", () => reject(new Error("closed"))); }) });
  const first = setup.run(account, { kind: "add", target, install: true }, live);
  await assert.rejects(setup.run(account, { kind: "add", target, install: false }, live), /already setting up/);
  setup.cancel();
  assert.deepEqual(await first, { status: "cancelled" });
  assert.deepEqual(await setup.run(account, { kind: "add", target, install: false }, live), { status: "done", runtimeId: SERVER, note: null });
});

test("installing sends the package, reports each step and keeps what the user should do", async () => {
  const written: (string | Uint8Array)[] = [];
  const steps: string[] = [];
  let closed = 0;
  const contents = new Uint8Array([1, 2, 3]);
  async function* output() { yield "[node] Downloading Node"; yield "unrelated output"; yield "[note] Run this there"; yield "[start] Starting Nora"; }
  const install = createServerInstaller({ readPackage: async () => contents,
    open(_target, command) {
      assert.match(command, /head -c 3 /);
      return { lines: output(), write: (data) => { written.push(data); }, finished: async () => undefined, close: () => { closed++; } };
    } });
  assert.deepEqual(await install(target, (step) => steps.push(step), live), { note: "Run this there" });
  assert.deepEqual(written, [contents]);
  assert.deepEqual(steps, ["Copying Nora to the server", "Downloading Node", "Starting Nora"]);
  assert.equal(closed, 1);
});

test("the command sent to a server is one its shell can run", { skip: process.platform === "win32" }, () => {
  const command = installCommand(4).replace("exec sh -c", "exec sh -n -c");
  assert.equal(spawnSync("sh", ["-c", command], { encoding: "utf8" }).stderr, "");
});

test("the installer is asked for by the exact name it is packed under", async (t) => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "nora-package-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  await mkdir(path.join(directory, "package"));
  await writeFile(path.join(directory, "package", "install.sh"), "");
  const packing = /run\("tar", \[(.+)\]\)/.exec(await readFile("scripts/buildServer.mjs", "utf8"))?.[1] ?? "";
  assert.match(packing, /"-C", "dist-server\/package", "\."$/);
  assert.equal(spawnSync("tar", ["-czf", "server.tar.gz", "-C", "package", "."], { cwd: directory }).status, 0);
  const names = spawnSync("tar", ["-tzf", "server.tar.gz"], { cwd: directory, encoding: "utf8" }).stdout.split(/\r?\n/);
  const asked = /tar -xzf \S+ -C \S+ (\S+install\.sh)/.exec(installCommand(4))?.[1];
  assert.ok(asked && names.includes(asked), `${asked} is not one of ${names.join(", ")}`);
});

test("only servers older than this app are offered an update", () => {
  const snapshot = (runtimeVersion: string): RuntimeSessionSnapshot => ({ connection: { kind: "idle" }, compatibility: null, infoRetry: "none", liveUpdates: false,
    info: { status: "ready", refreshing: false, value: { apiVersion: 1, runtimeVersion, installationId: SERVER, name: "Box", capabilities: [], cursor: 0 } as never } });
  const server = { ...directoryEntry(SERVER, "Box"), environment: "server" as const };
  const addresses = { get: () => target };
  assert.deepEqual(serverUpdate(server, snapshot("2.3.2"), "2.4.0", addresses), { from: "2.3.2", to: "2.4.0", target });
  assert.equal(serverUpdate(server, snapshot("2.4.0"), "2.4.0", addresses), null);
  assert.equal(serverUpdate(server, snapshot("2.5.0"), "2.4.0", addresses), null);
  assert.equal(serverUpdate(directoryEntry(SERVER, "Box"), snapshot("2.3.2"), "2.4.0", addresses), null);
});

test("a server's address is still known after a restart", async (t) => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "nora-addresses-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const file = path.join(directory, "server-addresses.json");
  await createServerAddresses(file).set(SERVER, target);
  const reopened = createServerAddresses(file);
  await reopened.set("server-installation-2", { destination: "other", port: 2222 });
  assert.deepEqual(reopened.get(SERVER), target);
});
