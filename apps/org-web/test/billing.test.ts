import { describe, expect, it } from "vitest";
import type { OrgBilling, PlusBilling } from "@shared/types/org-server/billing.types";
import { billingSummary, formatMoney, plusSummary, returnedFromCheckout } from "@/logic/billing";
import { restrictionNotice } from "@/logic/restriction";

const billing = (changes: Partial<OrgBilling>): OrgBilling => ({
  state: "none", checkoutOpen: true, people: 3, billedSeats: null, currency: "gbp", unitAmount: 500, renewsAt: null, endsAt: null, pastDueSince: null, freeUntil: null, readOnlyFrom: null, ...changes
});
const fact = (changes: Partial<OrgBilling>, label: string) => billingSummary(billing(changes), NOW).facts.find((item) => item.label === label)?.value;
const NOW = new Date("2027-01-10T12:00:00.000Z");
const DATE = "2027-01-22T12:00:00.000Z";

describe("the restriction notice", () => {
  const notice = (role: "owner" | "member", state?: "due" | "read-only") =>
    restrictionNotice({ you: { userId: "user_a", role, permissions: [] }, members: [], org: { id: "org_a", name: "Acme", createdAt: DATE, createdBy: "user_a" }, ...(state ? { restriction: { state, from: DATE } } : {}) });

  it("is shown only when billing affects the member, and points members to an owner", () => {
    expect(notice("owner")).toBeNull();
    expect(notice("owner", "due")?.title).toContain("2027");
    expect(notice("member", "read-only")?.detail).toContain("An owner");
  });
});

describe("billing summary", () => {
  it("offers a subscription for everyone in the organisation", () => {
    expect(billingSummary(billing({}), NOW).action).toEqual({ id: "subscribe", label: "Subscribe" });
    expect(fact({}, "Monthly cost")).toBe("£15");
  });

  it("offers nothing to pay while Nora Cloud is free", () => {
    expect(billingSummary(billing({ checkoutOpen: false }), NOW)).toMatchObject({ status: "Free for now", action: null, facts: [] });
    expect(billingSummary(billing({ checkoutOpen: false, state: "ended" }), NOW).action).toBeNull();
  });

  it("shows what is billed, not who has just joined", () => {
    expect(fact({ state: "active", billedSeats: 2, renewsAt: DATE }, "Monthly cost")).toBe("£10");
    expect(fact({ state: "active", billedSeats: 2, renewsAt: DATE }, "Next payment")).toContain("2027");
  });

  it("says when a cancelled subscription ends instead of when it renews", () => {
    const cancelled = { state: "active", billedSeats: 2, renewsAt: DATE, endsAt: DATE } as const;
    expect(billingSummary(billing(cancelled), NOW).status).toBe("Cancelled");
    expect(fact(cancelled, "Next payment")).toBeUndefined();
  });

  it("asks for a new card when a payment failed", () => {
    expect(billingSummary(billing({ state: "past-due", billedSeats: 3, pastDueSince: DATE }), NOW)).toMatchObject({ urgent: true, action: { id: "manage" } });
  });

  it("gives the date an unpaid organisation becomes read-only, then says that it is", () => {
    for (const state of ["none", "past-due", "ended"] as const) {
      const before = billingSummary(billing({ state, readOnlyFrom: DATE }), NOW);
      expect(before.urgent).toBe(true);
      expect(before.detail).toMatch(/becomes read-only on .*2027/);
      expect(billingSummary(billing({ state, readOnlyFrom: "2027-01-05T12:00:00.000Z" }), NOW).status).toBe("Read-only");
    }
  });

  it("says when the free period ends and that subscribing starts then", () => {
    const summary = billingSummary(billing({ checkoutOpen: false, freeUntil: DATE }), NOW);
    expect(summary).toMatchObject({ urgent: false, action: null });
    expect(summary.status).toMatch(/^Free until .*2027/);
  });

  it("formats pence only when there are any", () => {
    expect([formatMoney(500, "gbp"), formatMoney(750, "gbp"), formatMoney(120000, "gbp")]).toEqual(["£5", "£7.50", "£1,200"]);
  });

  it("recognises a return from the payment page", () => {
    expect(returnedFromCheckout("?checkout=done")).toBe(true);
    expect(returnedFromCheckout("")).toBe(false);
  });
});

describe("Nora Plus summary", () => {
  const plus = (changes: Partial<PlusBilling>) =>
    plusSummary({ state: "none", checkoutOpen: true, currency: "gbp", unitAmount: 500, renewsAt: null, endsAt: null, pastDueSince: null, serverBots: null, ...changes });

  it("offers it once it is on sale, and says so until then", () => {
    expect(plus({}).action).toEqual({ id: "subscribe", label: "Get Nora Plus" });
    expect(plus({}).status).toBeNull();
    expect(plus({ checkoutOpen: false })).toMatchObject({ status: "Coming soon", action: null, facts: [] });
  });

  it("leads to the right place in every other state", () => {
    expect(plus({ state: "active", renewsAt: DATE })).toMatchObject({ status: "Active", action: null, hasHistory: true, facts: [{ label: "Next payment" }] });
    expect(plus({ state: "active", endsAt: DATE }).action?.id).toBe("manage");
    expect(plus({ state: "past-due" })).toMatchObject({ urgent: true, action: { id: "manage" } });
    expect(plus({ state: "ended" }).action).toEqual({ id: "subscribe", label: "Subscribe again" });
    expect(plus({ state: "ended", checkoutOpen: false })).toMatchObject({ action: null, hasHistory: true });
  });
});
