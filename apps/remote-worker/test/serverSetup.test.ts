import { directoryErrorSchema } from "@shared/remote-access/directory";
import { serverLinkSchema } from "@shared/remote-access/serverLink";
import { SERVER_SETUP_LIMITS, SERVER_SETUP_ROUTES, redeemServerSetupResponseSchema, serverSetupResponseSchema,
  startServerSetupResponseSchema } from "@shared/remote-access/serverSetup";
import type { ServerSetupReport, ServerSetupState, StartedServerSetup } from "@shared/types/remote-access/serverSetup.types";
import { describe, expect, it } from "vitest";
import { checkSetup } from "../src/server-setup/alarm";
import type { TunnelInspection } from "../src/types/cloudflare.types";
import type { Harness } from "./types/harness.types";
import { apiRequest, createHarness, INSTALL_1, INSTALL_2, provisionBody, TEST_ISSUER, TOKENS, USER_A, WEB_ORIGIN } from "./fakes/harness";

const errorCode = async (response: Response): Promise<string> => directoryErrorSchema.parse(await response.json()).error.code;
const offer = (installationId: string) => ({ protocol: 1, installationId, name: "vps-1", port: 47900, runtimeVersion: "9.9.9" });

async function start(h: Harness): Promise<StartedServerSetup> {
  const response = await h.handle(apiRequest("POST", SERVER_SETUP_ROUTES.start, { body: { role: { id: "developer" } } }));
  expect(response.status).toBe(200);
  return startServerSetupResponseSchema.parse(await response.json());
}
const redeem = (h: Harness, code: string, installationId = INSTALL_1): Promise<Response> =>
  h.handle(apiRequest("POST", SERVER_SETUP_ROUTES.redeem, { token: null, body: { code, offer: offer(installationId) } }));
const report = (h: Harness, code: string, body: ServerSetupReport): Promise<Response> =>
  h.handle(apiRequest("POST", SERVER_SETUP_ROUTES.report, { token: null, body: { code, report: body } }));
async function state(h: Harness, { setupId }: StartedServerSetup): Promise<ServerSetupState> {
  return serverSetupResponseSchema.parse(await (await h.handle(apiRequest("GET", SERVER_SETUP_ROUTES.setup(setupId)))).json()).setup;
}

describe("adding a server with a setup code", () => {
  it("follows the install and links the server to the account that started it", async () => {
    const h = createHarness();
    const setup = await start(h);
    expect(await state(h, setup)).toEqual({ status: "installing", step: null });
    await report(h, setup.code, { kind: "step", step: "downloading" });
    expect(await state(h, setup)).toEqual({ status: "installing", step: "downloading" });

    const { link } = redeemServerSetupResponseSchema.parse(await (await redeem(h, setup.code)).json());
    expect(serverLinkSchema.parse(link)).toMatchObject({ ownerId: USER_A, issuer: TEST_ISSUER, role: { id: "developer" } });
    expect(link.registration.runtime).toMatchObject({ installationId: INSTALL_1, environment: "server", name: "vps-1" });
    expect(await state(h, setup)).toEqual({ status: "linking" });

    expect((await report(h, setup.code, { kind: "linked" })).status).toBe(200);
    expect(await state(h, setup)).toEqual({ status: "linked", installationId: INSTALL_1, name: "vps-1" });
    expect(await h.service.list(USER_A)).toHaveLength(1);
  });

  it("never stores the code", async () => {
    const h = createHarness();
    const { code } = await start(h);
    expect(JSON.stringify([...h.setups.records.values()])).not.toContain(code.split(".")[1]);
  });

  it("lets only the first of two servers use a code", async () => {
    const h = createHarness();
    const { code } = await start(h);
    const statuses = (await Promise.all([redeem(h, code, INSTALL_1), redeem(h, code, INSTALL_2)])).map(({ status }) => status);
    expect(statuses.sort()).toEqual([200, 403]);
    expect(await h.service.list(USER_A)).toHaveLength(1);
  });

  it("answers the same server again when its link was lost, until it confirms", async () => {
    const h = createHarness();
    const { code } = await start(h);
    await redeem(h, code);
    expect((await redeem(h, code)).status).toBe(200);
    await report(h, code, { kind: "linked" });
    // A lost answer to the confirmation is repeated too.
    expect((await report(h, code, { kind: "linked" })).status).toBe(200);
    expect((await redeem(h, code)).status).toBe(403);
    expect(await h.service.list(USER_A)).toHaveLength(1);
  });

  it("refuses a wrong code for a real setup, and a code that ran out", async () => {
    const h = createHarness();
    const setup = await start(h);
    expect((await redeem(h, `${setup.setupId}.${"A".repeat(43)}`)).status).toBe(403);
    h.tick(SERVER_SETUP_LIMITS.codeLifetimeMs);
    expect((await redeem(h, setup.code)).status).toBe(403);
    expect((await report(h, setup.code, { kind: "step", step: "starting" })).status).toBe(403);
    expect(await state(h, setup)).toEqual({ status: "expired" });
    expect(h.tunnels.calls).toEqual([]);
  });

  it("refuses a confirmation from a server that never joined", async () => {
    const h = createHarness();
    const { code } = await start(h);
    expect((await report(h, code, { kind: "linked" })).status).toBe(403);
  });
});

describe("a setup that ends early", () => {
  it("shows why the install failed and takes the server off the account", async () => {
    const h = createHarness();
    const setup = await start(h);
    await redeem(h, setup.code);
    await report(h, setup.code, { kind: "failed", message: "Nora did not start on the server." });
    expect(await state(h, setup)).toEqual({ status: "failed", message: "Nora did not start on the server." });
    expect(await h.service.list(USER_A)).toEqual([]);
    expect(h.tunnels.liveTunnels()).toEqual([]);
    expect((await redeem(h, setup.code)).status).toBe(403);
  });

  it("stops the code working once cancelled, but not after the server joined", async () => {
    const h = createHarness();
    const cancel = ({ setupId }: StartedServerSetup) => h.handle(apiRequest("DELETE", SERVER_SETUP_ROUTES.setup(setupId)));
    const first = await start(h);
    await cancel(first);
    expect(await state(h, first)).toEqual({ status: "cancelled" });
    expect((await redeem(h, first.code)).status).toBe(403);

    const second = await start(h);
    await redeem(h, second.code);
    await report(h, second.code, { kind: "linked" });
    await cancel(second);
    expect((await state(h, second)).status).toBe("linked");
    expect(await h.service.list(USER_A)).toHaveLength(1);
  });

  it("removes a server registered while its setup was being cancelled", async () => {
    const h = createHarness();
    const setup = await start(h);
    h.setups.beforeClaimCheck = async () => { h.setups.core(setup.setupId).cancel(USER_A); };
    expect((await redeem(h, setup.code)).status).toBe(403);
    expect(await h.service.list(USER_A)).toEqual([]);
  });
});

describe("who may use a setup", () => {
  it("hides it from other accounts", async () => {
    const h = createHarness();
    const { setupId } = await start(h);
    for (const method of ["GET", "DELETE"]) {
      expect((await h.handle(apiRequest(method, SERVER_SETUP_ROUTES.setup(setupId), { token: TOKENS.userB }))).status).toBe(404);
    }
  });

  it("needs a sign-in to start one, and a place on the account", async () => {
    const h = createHarness({ maxRuntimesPerUser: 1 });
    const body = { role: { id: "developer" } };
    expect((await h.handle(apiRequest("POST", SERVER_SETUP_ROUTES.start, { token: null, body }))).status).toBe(401);
    await h.handle(apiRequest("POST", "/v1/runtimes/provision", { body: provisionBody(INSTALL_2) }));
    expect(await errorCode(await h.handle(apiRequest("POST", SERVER_SETUP_ROUTES.start, { body })))).toBe("quota");
  });

  it("refuses codes from browsers, and limits guesses by address", async () => {
    const h = createHarness();
    const { code } = await start(h);
    const body = { code, offer: offer(INSTALL_1) };
    expect((await h.handle(apiRequest("POST", SERVER_SETUP_ROUTES.redeem, { token: null, origin: WEB_ORIGIN, body }))).status).toBe(403);
    h.limiter.denied.add("server-setup");
    const request = apiRequest("POST", SERVER_SETUP_ROUTES.redeem, { token: null, body });
    request.headers.set("CF-Connecting-IP", "203.0.113.9");
    expect((await h.handle(request)).status).toBe(429);
    expect(h.limiter.calls.at(-1)).toEqual({ scope: "server-setup", key: "203.0.113.9" });
  });

  it("is unavailable where setups cannot be kept", async () => {
    const h = createHarness({ serverSetupsConfigured: false });
    expect((await h.handle(apiRequest("POST", SERVER_SETUP_ROUTES.start, { body: { role: { id: "developer" } } }))).status).toBe(404);
  });
});

describe("a server that never confirms", () => {
  const check = async (h: Harness, { setupId }: StartedServerSetup, status: TunnelInspection["status"], disconnectedAt: string | null = null) =>
    checkSetup({ core: h.setups.core(setupId), provisioning: h.service, tunnels: {
      inspect: async (id) => ({ id, name: "tunnel", status, createdAt: null, disconnectedAt, deleted: false }) } });
  const unconfirmed = async (h: Harness): Promise<StartedServerSetup> => {
    const setup = await start(h);
    await redeem(h, setup.code);
    h.tick(SERVER_SETUP_LIMITS.confirmMs);
    return setup;
  };

  it("is kept when it connected", async () => {
    const h = createHarness();
    const setup = await unconfirmed(h);
    await check(h, setup, "healthy");
    expect(await state(h, setup)).toMatchObject({ status: "linked" });
    expect(await h.service.list(USER_A)).toHaveLength(1);
  });

  it.each([["never connected", "inactive", null], ["was last connected before this setup", "down", "2026-11-01T00:00:00.000Z"]] as const)(
    "is taken off the account when it %s", async (_label, status, disconnectedAt) => {
      const h = createHarness();
      const setup = await unconfirmed(h);
      await check(h, setup, status, disconnectedAt);
      expect((await state(h, setup)).status).toBe("failed");
      expect(await h.service.list(USER_A)).toEqual([]);
    });

  it("is left alone while its connection cannot be checked", async () => {
    const h = createHarness();
    const setup = await unconfirmed(h);
    await expect(check(h, setup, null)).rejects.toThrow();
    expect(await h.service.list(USER_A)).toHaveLength(1);
  });

  it("is not checked early, and a finished setup is forgotten after a day", async () => {
    const h = createHarness();
    const setup = await start(h);
    await redeem(h, setup.code);
    const claimedAt = Date.parse(setup.expiresAt) - SERVER_SETUP_LIMITS.codeLifetimeMs;
    expect(await check(h, setup, "inactive")).toBe(claimedAt + SERVER_SETUP_LIMITS.confirmMs);
    await report(h, setup.code, { kind: "linked" });
    const forgetAt = Date.parse(setup.expiresAt) + SERVER_SETUP_LIMITS.retentionMs;
    expect(await check(h, setup, "healthy")).toBe(forgetAt);
    h.tick(forgetAt - claimedAt);
    expect(await check(h, setup, "healthy")).toBeNull();
  });
});
