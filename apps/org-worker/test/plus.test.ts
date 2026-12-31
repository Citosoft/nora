import { describe, expect, it } from "vitest";
import { plusBillingSchema } from "@shared/org-server/billing";
import { ADA, BOB } from "./fakes/coreHarness";
import { createHttpHarness, SERVER_ORIGIN } from "./fakes/httpHarness";
import type { AccountPlans, PlusService } from "../src/types/billing.types";

const VIEW = { state: "none", checkoutOpen: true, currency: "gbp", unitAmount: 300, renewsAt: null, endsAt: null, pastDueSince: null };
const ROUTES = [["GET", "/v1/plus"], ["POST", "/v1/plus/checkout"], ["POST", "/v1/plus/portal"]] as const;

function plusServer(changes: Partial<PlusService> = {}, accountPlans?: AccountPlans) {
  const calls: unknown[][] = [];
  const h = createHttpHarness({ plus: {
    async view(...args) { calls.push(["view", ...args]); return VIEW; },
    async checkout(...args) { calls.push(["checkout", ...args]); return { kind: "redirect", url: "https://checkout.stripe.com/c/1" }; },
    async portal(...args) { calls.push(["portal", ...args]); return { kind: "redirect", url: "https://billing.stripe.com/p/1" }; },
    ...changes
  }, ...(accountPlans === undefined ? {} : { accountPlans }) });
  return { h, calls };
}

describe("Nora Plus routes", () => {
  it("act for the signed-in person, who needs no organisation", async () => {
    const { h, calls } = plusServer();
    expect(plusBillingSchema.parse((await h.send(ADA, "GET", "/v1/plus")).json)).toEqual({ ...VIEW, serverBots: null });
    expect((await h.send(BOB, "POST", "/v1/plus/checkout")).json).toEqual({ url: "https://checkout.stripe.com/c/1" });
    expect((await h.send(ADA, "POST", "/v1/plus/portal")).status).toBe(200);
    const returnUrl = `${SERVER_ORIGIN}/admin/plus`;
    expect(calls).toEqual([["view", ADA.userId], ["checkout", BOB.userId, expect.objectContaining({ returnUrl })], ["portal", ADA.userId, returnUrl]]);
  });

  it("say how long the person's own trial lasts, and still load when that is unknown", async () => {
    const trial = { kind: "trial", endsAt: "2027-01-13T10:00:00.000Z" };
    const asked: string[] = [];
    const { h } = plusServer({}, { serverBots: async (userId) => { asked.push(userId); return trial; } });
    expect((await h.send(ADA, "GET", "/v1/plus")).json).toMatchObject({ serverBots: trial });
    expect(asked).toEqual([ADA.userId]);
    const broken = plusServer({}, { serverBots: async () => { throw new Error("down"); } });
    expect((await broken.h.send(ADA, "GET", "/v1/plus")).json).toEqual({ ...VIEW, serverBots: null });
  });

  it("say why nothing can be opened, without the provider's details", async () => {
    const { h } = plusServer({ checkout: async () => ({ kind: "subscribed" }), portal: async () => ({ kind: "no-customer" }), view: async () => { throw new Error("rk_secret detail"); } });
    expect((await h.send(ADA, "POST", "/v1/plus/checkout")).status).toBe(409);
    expect((await h.send(ADA, "POST", "/v1/plus/portal")).status).toBe(409);
    const failed = await h.send(ADA, "GET", "/v1/plus");
    expect(failed.status).toBe(500);
    expect(JSON.stringify(failed.json)).not.toContain("rk_secret");
  });

  it.each(ROUTES)("do not exist on a server that does not sell it: %s %s", async (method, route) => {
    expect((await createHttpHarness().send(ADA, method, route)).status).toBe(404);
  });
});
