import { accountPlanSchema } from "@shared/remote-access/plan";
import { directoryErrorSchema } from "@shared/remote-access/directory";
import { describe, expect, it } from "vitest";
import { ADMIN_ORIGIN, apiRequest, createHarness, INSTALL_1, INSTALL_2, provisionBody, TOKENS, USER_A } from "./fakes/harness";
import type { Harness } from "./types/harness.types";

const DAY = 24 * 60 * 60 * 1000;
const read = async (h: Harness, token: string = TOKENS.userA) => accountPlanSchema.parse(await (await h.handle(apiRequest("GET", "/v1/plan", { token }))).json());
const start = async (h: Harness) => accountPlanSchema.parse(await (await h.handle(apiRequest("POST", "/v1/plan/server-bots-trial"))).json());
const add = (h: Harness, id: string) => h.handle(apiRequest("POST", "/v1/runtimes/provision", { body: provisionBody(id) }));

describe("plan", () => {
  it("limits nothing on servers until a trial length is set", async () => {
    const h = createHarness();
    expect(await read(h)).toEqual({ plan: "free", maxRuntimes: 3, serverBots: { kind: "unlimited" }, upgradeUrl: null });
    expect((await start(h)).serverBots).toEqual({ kind: "unlimited" });
    expect(h.clerk.merges).toBe(0);
  });

  it("starts one trial per account and never moves it", async () => {
    const h = createHarness({ serverBotsTrialDays: 14, upgradeUrl: "https://teams.withnora.run/admin/plus" });
    expect((await read(h)).serverBots).toEqual({ kind: "trial-available", days: 14 });
    const first = await start(h);
    expect(first.serverBots).toEqual({ kind: "trial", endsAt: "2026-11-30T10:00:00.000Z" });
    h.tick(20 * DAY);
    expect(await start(h)).toEqual(first);
    expect(await read(h)).toEqual(first);
    expect((await read(h, TOKENS.userB)).serverBots.kind).toBe("trial-available");
  });

  it("lifts the limits with Nora Plus and restores them after it", async () => {
    const h = createHarness({ serverBotsTrialDays: 14 });
    const trial = await start(h);
    h.billing.plus.add(USER_A);
    expect(await read(h)).toMatchObject({ plan: "plus", maxRuntimes: 10, serverBots: { kind: "unlimited" } });
    h.billing.plus.delete(USER_A);
    expect(await read(h)).toEqual(trial);
  });

  it("says so when billing cannot be reached, rather than guessing", async () => {
    const h = createHarness({ serverBotsTrialDays: 14 });
    h.billing.failing = true;
    expect((await h.handle(apiRequest("GET", "/v1/plan"))).status).toBe(502);
  });

  it("is not available to an org web admin sign-in", async () => {
    const h = createHarness();
    expect((await h.handle(apiRequest("GET", "/v1/plan", { token: TOKENS.userAOnAdmin }))).status).toBe(403);
    expect((await h.handle(apiRequest("GET", "/v1/plan", { origin: ADMIN_ORIGIN }))).status).toBe(403);
  });
});

describe("device limit", () => {
  it("refuses a device over the free limit and allows it with Nora Plus", async () => {
    const h = createHarness({ maxRuntimesPerUser: 1 });
    await add(h, INSTALL_1);
    h.tick();
    const refused = await add(h, INSTALL_2);
    expect(directoryErrorSchema.parse(await refused.json()).error).toEqual({ code: "quota", message: "Your plan covers 1 device. Remove one before adding another." });
    h.billing.plus.add(USER_A);
    expect((await add(h, INSTALL_2)).status).toBe(200);
  });

  it("never stops anyone while billing is out of reach", async () => {
    const h = createHarness({ maxRuntimesPerUser: 1 });
    await add(h, INSTALL_1);
    h.tick();
    h.billing.failing = true;
    expect((await add(h, INSTALL_2)).status).toBe(200);
  });
});
