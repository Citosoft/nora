import assert from "node:assert/strict";
import { rmSync } from "node:fs";
import { mkdir, mkdtemp, realpath } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { getNoraRoot, configureNoraRoot } from "@main/noraPaths";
import { openServerHost } from "@main/server/host";
import { assertNotRunning, openControlSocket, sendControl } from "@main/server/controlSocket";
import { controlSocketPath } from "@main/server/paths";

test("a server opens, takes commands, adds a project and keeps it after a restart", { skip: process.platform === "win32" }, async (t) => {
  // Socket paths are limited to about 100 characters, which macOS's own temporary folder nearly fills.
  const directory = await realpath(await mkdtemp(join(process.platform === "darwin" ? "/tmp" : tmpdir(), "nora-host-")));
  const previousRoot = getNoraRoot();
  t.after(() => configureNoraRoot(previousRoot));
  // Opening a workspace also refreshes its summary in the background, which would recreate a folder removed any sooner.
  process.once("exit", () => rmSync(directory, { recursive: true, force: true }));
  const home = join(directory, "home");
  const project = join(directory, "project");
  await mkdir(project);
  const socket = controlSocketPath(home);
  await assert.rejects(sendControl(socket, { kind: "status" }), /not running/);

  let host = await openServerHost({ directory: home, version: "1.0.0" });
  let control = await openControlSocket(socket, host.handlers);
  // Also after a failed check, or the open server would keep the test process alive.
  t.after(async () => { await control.close(); await host.shutdown(); });
  await host.start();
  await assert.rejects(assertNotRunning(socket), /already running/);
  assert.equal((await sendControl(socket, { kind: "status" })).linked, false);
  assert.deepEqual(await sendControl(socket, { kind: "add-project", path: project }), { name: "project", path: project });
  await assert.rejects(sendControl(socket, { kind: "add-project", path: join(directory, "missing") }), /does not exist/);
  await control.close();
  await host.shutdown();

  host = await openServerHost({ directory: home, version: "1.0.0" });
  control = await openControlSocket(socket, host.handlers);
  assert.ok((await sendControl(socket, { kind: "status" })).workspaces.some((workspace) => workspace.path === project));
});
