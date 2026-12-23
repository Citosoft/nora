import { describe, expect, it } from "vitest";
import { orgBillingSchema } from "@shared/org-server/billing";
import { ADA, BOB, CY } from "./fakes/coreHarness";
import { createHttpHarness, SERVER_ORIGIN } from "./fakes/httpHarness";
import type { BillingCheckout, BillingService } from "../src/types/billing.types";

const VIEW = { state: "none", checkoutOpen: true, billedSeats: null, currency: "gbp", unitAmount: 500, renewsAt: null, endsAt: null, pastDueSince: null, freeUntil: null, readOnlyFrom: null };

/** A server whose billing service records its calls, with Ada as owner and Bob as an admin. */
async function billedServer(changes: Partial<BillingService> = {}) {
  const calls: unknown[][] = [];
  const h = createHttpHarness({
    billing: {
      async view(...args) { calls.push(["view", ...args]); return VIEW; },
      async checkout(...args: [string, BillingCheckout]) { calls.push(["checkout", ...args]); return { kind: "redirect", url: "https://checkout.stripe.com/c/1" }; },
      async portal(...args) { calls.push(["portal", ...args]); return { kind: "redirect", url: "https://billing.stripe.com/p/1" }; },
      async report() { return { readOnlyFrom: null }; },
      async close(...args) { calls.push(["close", ...args]); },
      ...changes
    }
  });
  const { org } = (await h.send(ADA, "POST", "/v1/orgs", { name: "Acme" })).json as { org: { id: string } };
  const { code } = (await h.send(ADA, "POST", `/v1/orgs/${org.id}/invites`, { role: "admin", email: BOB.email, emailDomain: null, expiresInHours: 24, maxUses: 1 })).json as { code: string };
  await h.send(BOB, "POST", `/v1/orgs/${org.id}/join`, { code });
  return { h, calls, path: `/v1/orgs/${org.id}`, orgId: org.id };
}

const ROUTES = [["GET", "/billing"], ["POST", "/billing/checkout"], ["POST", "/billing/portal"]] as const;

describe("billing routes", () => {
  it("show an owner the plan with the current number of people", async () => {
    const { h, path } = await billedServer();
    const { status, json } = await h.send(ADA, "GET", `${path}/billing`);
    expect(status).toBe(200);
    expect(orgBillingSchema.parse(json)).toMatchObject({ people: 2, unitAmount: 500 });
  });

  it("open payment pages for the counted people, returning to this server", async () => {
    const { h, calls, path, orgId } = await billedServer();
    const returnUrl = `${SERVER_ORIGIN}/admin/orgs/${orgId}/billing`;
    expect((await h.send(ADA, "POST", `${path}/billing/checkout`)).json).toEqual({ url: "https://checkout.stripe.com/c/1" });
    expect((await h.send(ADA, "POST", `${path}/billing/portal`)).status).toBe(200);
    expect(calls).toEqual([["checkout", orgId, { name: "Acme", email: ADA.email, seats: 2, returnUrl }], ["portal", orgId, returnUrl]]);
  });

  it.each(ROUTES)("refuse everyone but owners before billing is called: %s %s", async (method, route) => {
    const { h, calls, path } = await billedServer();
    expect((await h.send(BOB, method, path + route)).status).toBe(403);
    expect((await h.send(CY, method, path + route)).status).toBe(404);
    expect(calls).toEqual([]);
  });

  it.each(ROUTES)("do not exist on a server without billing: %s %s", async (method, route) => {
    const h = createHttpHarness();
    const { org } = (await h.send(ADA, "POST", "/v1/orgs", { name: "Acme" })).json as { org: { id: string } };
    expect((await h.send(ADA, method, `/v1/orgs/${org.id}${route}`)).status).toBe(404);
  });

  it("explain a failure without its details", async () => {
    const { h, path } = await billedServer({ view: async () => { throw new Error("rk_secret detail"); } });
    const { status, json } = await h.send(ADA, "GET", `${path}/billing`);
    expect(status).toBe(500);
    expect(JSON.stringify(json)).not.toContain("detail");
  });
});

describe("deleting a billed organisation", () => {
  it("cancels its subscription first, for owners only", async () => {
    const { h, calls, path, orgId } = await billedServer();
    expect((await h.send(BOB, "DELETE", path)).status).toBe(403);
    expect(calls).toEqual([]);
    expect((await h.send(ADA, "DELETE", path)).status).toBe(200);
    expect(calls).toEqual([["close", orgId]]);
  });

  it("does not happen when the subscription cannot be cancelled", async () => {
    const { h, path } = await billedServer({ close: async () => { throw new Error("offline"); } });
    expect((await h.send(ADA, "DELETE", path)).status).toBe(500);
    expect((await h.send(ADA, "GET", path)).status).toBe(200);
  });
});

describe("a read-only organisation", () => {
  const PASSED = "2026-11-20T00:00:00.000Z";

  it("refuses new work until an owner's Billing page shows it is paid", async () => {
    let readOnlyFrom: string | null = PASSED;
    const { h, path } = await billedServer({ view: async () => ({ ...VIEW, readOnlyFrom }) });
    const rename = () => h.send(ADA, "PATCH", path, { name: "New name" });
    await h.send(ADA, "GET", `${path}/billing`);
    expect((await rename()).status).toBe(403);
    expect(await h.send(BOB, "GET", path)).toMatchObject({ status: 200, json: { org: { name: "Acme" }, restriction: { state: "read-only", from: PASSED } } });
    readOnlyFrom = null;
    await h.send(ADA, "GET", `${path}/billing`);
    expect((await rename()).status).toBe(200);
  });

  it("cannot be released by anyone but an owner", async () => {
    const { h, path } = await billedServer({ view: async () => ({ ...VIEW, readOnlyFrom: PASSED }) });
    expect((await h.send(BOB, "GET", `${path}/billing`)).status).toBe(403);
    expect((await h.send(ADA, "PATCH", path, { name: "Still open" })).status).toBe(200);
  });
});
