import assert from "node:assert/strict";
import test from "node:test";
import { serviceFixture } from "./serviceFixture";
import type { ProvisionRuntimeResponse } from "@shared/types/remote-access/directory.types";

const tick = () => new Promise<void>((resolve) => setImmediate(resolve));

test("remote access is off by default; enable owns transports and shutdown preserves the opt-in", async () => {
  const f = serviceFixture(); await f.service.start();
  assert.equal(f.service.isEnabled(), false); assert.equal(f.counts().started, 0);
  await f.service.enable();
  assert.equal(f.service.view().status.status, "connected"); assert.equal(f.permits(), true);
  assert.equal(f.state().connectorSecret, "encrypted:connector-token");
  assert.equal(f.state().port, 43210);
  await f.service.shutdown(); assert.equal(f.permits(), false);
  assert.equal(f.state().enabled, true);
  assert.equal(f.counts().serverClosed, 1); assert.equal(f.counts().connectorStopped, 1);
  const resumed = serviceFixture(f.state()); await resumed.service.start();
  assert.equal(resumed.counts().provisioned, 0); assert.equal(resumed.service.view().status.status, "connected");
  await resumed.service.shutdown();
});

test("offline disable revokes locally and persists cleanup for the owner to retry", async () => {
  const f = serviceFixture(undefined, { async remove() { throw new Error("Offline"); } });
  await f.service.start(); await f.service.enable();
  const disabled = f.service.disable(); assert.equal(f.permits(), false); assert.equal(f.service.isEnabled(), false);
  await disabled;
  assert.equal(f.service.view().pendingCleanup, true); assert.equal(f.state().connectorSecret, null);
  assert.equal(f.counts().serverClosed, 1); assert.equal(f.counts().connectorStopped, 1);
  await f.service.shutdown();
  const resumed = serviceFixture(f.state()); await resumed.service.start();
  assert.equal(resumed.counts().removed, 1); assert.equal(resumed.service.view().pendingCleanup, false);
  assert.equal(resumed.counts().started, 0); await resumed.service.shutdown();
});

test("sign-out or switching accounts pauses immediately; only the stored owner resumes", async () => {
  const f = serviceFixture(); await f.service.start(); await f.service.enable();
  f.setSession(null); f.service.sessionChanged(); assert.equal(f.permits(), false);
  await tick(); assert.deepEqual(f.service.view().status, { status: "paused", reason: "signed-out" });
  f.setSession({ userId: "another-account", sessionId: "session-b" }); f.service.sessionChanged(); await tick();
  assert.deepEqual(f.service.view().status, { status: "paused", reason: "different-account" });
  assert.equal(f.counts().started, 1);
  f.setSession({ userId: "owner", sessionId: "session-c" }); f.service.sessionChanged(); await tick();
  assert.equal(f.service.view().status.status, "connected"); assert.equal(f.permits(), true);
  assert.equal(f.counts().provisioned, 1); assert.equal(f.counts().started, 2);
  await f.service.shutdown();
});

test("disable during provisioning cannot resurrect a late tunnel or write its token", async () => {
  let finish = (_value: ProvisionRuntimeResponse): void => {};
  let entered = (): void => {};
  const waiting = new Promise<void>((resolve) => { entered = resolve; });
  const f = serviceFixture(undefined, { provision: async () => { entered(); return new Promise((resolve) => { finish = resolve; }); } });
  await f.service.start();
  const enable = f.service.enable(); const rejected = assert.rejects(enable, /changed/);
  await waiting;
  const disable = f.service.disable();
  finish({ runtime: f.runtime, connectorToken: "late-secret" });
  await rejected; await disable;
  assert.equal(f.counts().started, 0); assert.equal(f.state().enabled, false);
  assert.equal(f.state().connectorSecret, null); assert.equal(f.permits(), false);
  await f.service.shutdown();
});

test("rotate stops old transports before starting replacement credentials", async () => {
  let rotations = 0;
  const f = serviceFixture(undefined, { async rotate() { rotations += 1; return { runtime: f.runtime, connectorToken: "new-secret" }; } });
  await f.service.start(); await f.service.enable(); await f.service.rotate();
  assert.equal(rotations, 1); assert.equal(f.state().connectorSecret, "encrypted:new-secret");
  assert.equal(f.counts().serverClosed, 1); assert.equal(f.counts().connectorStopped, 1);
  assert.equal(f.counts().started, 2);
  assert.equal((await f.service.rename(" My computer ")).runtime?.name, "My computer");
  await f.service.adoptName("Kitchen Mac");
  assert.equal(f.service.view().runtime?.name, "Kitchen Mac");
  assert.equal(f.state().name, "Kitchen Mac", "kept for the next time it registers");
  await f.service.shutdown();
});

test("cleanup failures keep their actionable cause on enable and retry, then recover when fixed", async () => {
  let offline = true;
  const f = serviceFixture(undefined, { async remove() { if (offline) throw new Error("Sign in again to use account services."); } });
  await f.service.start(); await f.service.enable(); await f.service.disable();
  assert.equal(f.service.view().pendingCleanup, true);
  await assert.rejects(f.service.enable(), /Sign in again/);
  assert.deepEqual(f.service.view().status, { status: "error", message: "Sign in again to use account services.", retryable: true });
  await assert.rejects(f.service.retry(), /Sign in again/);
  assert.equal(f.service.view().pendingCleanup, true);
  assert.equal(f.service.isEnabled(), false);
  offline = false;
  await f.service.retry();
  assert.equal(f.service.view().pendingCleanup, false);
  assert.equal(f.service.view().status.status, "disabled");
  await f.service.enable();
  assert.equal(f.service.view().status.status, "connected");
  await f.service.shutdown();
});

test("devices reaching the runtime show in the view and are forgotten on disable or account change", async () => {
  const f = serviceFixture(); await f.service.start(); await f.service.enable();
  const phone = { userId: "owner", sessionId: "phone-session", expiresAt: Date.now() + 60_000 };
  const changes: number[] = [];
  f.service.subscribe((view) => changes.push(view.devices.length));
  f.presence().seen(phone, "iPhone · Nora app");
  const release = f.presence().connect(phone, () => {});
  assert.deepEqual(f.service.view().devices.map((device) => [device.label, device.connected]), [["iPhone · Nora app", true]]);
  assert.deepEqual(changes, [1, 1]);
  release();
  assert.equal(f.service.view().devices[0].connected, false);
  f.setSession({ userId: "owner", sessionId: "session-b" }); f.service.sessionChanged();
  assert.deepEqual(f.service.view().devices, []);
  await tick();
  f.presence().seen(phone, null);
  assert.equal(f.service.view().devices.length, 1);
  await f.service.disable();
  assert.deepEqual(f.service.view().devices, []);
  await f.service.shutdown();
});

test("disconnecting a device refuses its session, survives a restart and is forgotten when remote access is turned off", async () => {
  const f = serviceFixture(); await f.service.start(); await f.service.enable();
  const phone = { userId: "owner", sessionId: "phone-session", expiresAt: Date.now() + 60_000 };
  let closed = 0;
  f.presence().seen(phone, "iPhone · Nora app");
  f.presence().connect(phone, () => { closed += 1; });
  const view = await f.service.disconnectDevice("phone-session");
  assert.equal(closed, 1);
  assert.deepEqual(view.devices, []);
  assert.equal(f.presence().revoked("phone-session"), true);
  assert.equal(f.permits(), true, "other sessions of the owner are still allowed");
  assert.deepEqual(f.state().revokedSessions, ["phone-session"]);
  await f.service.shutdown();
  const resumed = serviceFixture(f.state()); await resumed.service.start();
  assert.equal(resumed.presence().revoked("phone-session"), true);
  await resumed.service.disable();
  assert.deepEqual(resumed.state().revokedSessions, []);
  await resumed.service.shutdown();
});

test("returning installations reprovision before starting an expired cached connector", async () => {
  const f = serviceFixture();
  await f.service.start(); await f.service.enable(); await f.service.shutdown();
  const saved = f.state();
  assert.ok(saved.runtime);
  saved.runtime.registeredAt = new Date(Date.now() - 91 * 86400000).toISOString();
  const resumed = serviceFixture(saved);
  await resumed.service.start();
  assert.equal(resumed.counts().provisioned, 1);
  assert.equal(resumed.service.view().status.status, "connected");
  await resumed.service.shutdown();
});

test("phone pushes go out as the provisioned installation, and are skipped when signed out, another account or not provisioned", async () => {
  const notice = { kind: "finished" as const, id: "outcome:c:r", title: "Fix the build", body: "Done", target: { kind: "inbox" as const } };
  const f = serviceFixture(); await f.service.start();
  assert.deepEqual(await f.service.notifyPhones([notice]), { kind: "skipped" });
  await f.service.enable();
  assert.deepEqual(await f.service.notifyPhones([notice]), { kind: "sent", delivered: 1 });
  assert.deepEqual(f.pushes, [{ installationId: "installation-123456", notifications: [notice] }]);
  f.setSession({ userId: "another-account", sessionId: "session-b" });
  assert.deepEqual(await f.service.notifyPhones([notice]), { kind: "skipped" });
  f.setSession(null);
  assert.deepEqual(await f.service.notifyPhones([notice]), { kind: "skipped" });
  assert.equal(f.pushes.length, 1);
  await f.service.shutdown();
});
