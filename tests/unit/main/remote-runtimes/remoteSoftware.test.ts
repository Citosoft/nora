import assert from "node:assert/strict";
import test from "node:test";
import type { Software, SoftwareRequest } from "@shared/types/software-updates/software.types";
import { connectedDesktop, remoteComputer, until } from "./remoteFixture";

const STUDIO = "studio-computer-01";
const SERVER = "server-computer-01";

test("another computer's software is read and updated over the connection, except where Nora is too old", { timeout: 20_000 }, async (t) => {
  const [studio, server] = await Promise.all([remoteComputer(t, STUDIO, "Studio"), remoteComputer(t, SERVER, "Server")]);
  await server.stop();
  const software: Software = { checkedAt: "2026-12-30T00:00:00.000Z", app: null, providers: [{ id: "codex", label: "Codex", installed: true, version: "0.45.0", latest: "0.46.0", update: { status: "available" } }] };
  const requests: SoftwareRequest[] = [];
  server.options.software = { async handle(request) { requests.push(request); if (request.kind === "update-app") throw new Error("secret path"); return software; } };
  await server.restart();
  const desktop = connectedDesktop(t, [studio, server]);
  desktop.service.start();
  await until(() => desktop.service.view().runtimes.length === 2 && desktop.service.view().runtimes.every(({ connection }) => connection.status === "online"), "both connections");
  assert.deepEqual(desktop.service.view().runtimes.map(({ offers }) => offers.software), [false, true]);
  assert.ok(desktop.service.view().runtimes.every(({ version }) => version));
  const endpoint = (runtimeId: string) => { const found = desktop.service.endpoint(runtimeId); assert.ok(found); return found; };
  assert.deepEqual(await endpoint(SERVER).software({ kind: "read", recheck: true }), software);
  await endpoint(SERVER).software({ kind: "update-providers", providerIds: ["codex"] });
  assert.deepEqual(requests, [{ kind: "read", recheck: true }, { kind: "update-providers", providerIds: ["codex"] }]);
  await assert.rejects(endpoint(SERVER).software({ kind: "update-app" }), (error: Error) => !error.message.includes("secret"));
  await assert.rejects(endpoint(STUDIO).software({ kind: "read", recheck: false }), /Update Nora on Studio/);
});
