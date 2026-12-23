import { describe, expect, it } from "vitest";
import { createStandingReporter } from "../src/core/billing";
import { createOrgHubCore } from "../src/core/orgHubCore";
import { ADA, BOB, createCoreHarness, CY, orgWith } from "./fakes/coreHarness";
import { randomIds } from "../src/core/randomIds";
import { createSqliteDatabase } from "./fakes/sqliteDatabase";
import type { OrgDetail } from "@shared/types/org-server/organizations.types";
import type { BillingReport } from "../src/types/billing.types";

const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;

function reporting() {
  const db = createSqliteDatabase();
  const h = createCoreHarness(db);
  orgWith(h, [[BOB, "admin"], [CY, "member"]]);
  const sent: BillingReport[] = [];
  const errors: unknown[] = [];
  const billing = { failing: false, readOnlyFrom: null as string | null, during: (): void => undefined };
  const reporter = createStandingReporter({
    source: h.core, clock: { now: h.now }, onError: (error) => errors.push(error),
    billing: {
      async report(_orgId, org) {
        if (billing.failing) throw new Error("offline");
        billing.during();
        sent.push(org);
        return { readOnlyFrom: billing.readOnlyFrom };
      }
    }
  });
  /** Owing since now, so read-only in `days`. */
  const owe = async (days: number): Promise<void> => {
    billing.readOnlyFrom = new Date(h.now().getTime() + days * DAY).toISOString();
    h.advance(HOUR);
    await reporter.used();
  };
  const restriction = (actor: typeof ADA) => (h.ok(actor, { kind: "detail" }) as OrgDetail).restriction?.state;
  const rename = () => h.call(ADA, { kind: "rename", name: "Renamed" });
  return { db, h, reporter, sent, errors, billing, owe, restriction, rename };
}

describe("billing reports", () => {
  it("are sent when the number of people changes, and otherwise hourly", async () => {
    const { h, reporter, sent } = reporting();
    await reporter.used();
    await reporter.used();
    h.ok(ADA, { kind: "remove-member", userId: CY.userId });
    await reporter.used();
    h.advance(HOUR);
    await reporter.used();
    expect(sent.map(({ people }) => people)).toEqual([3, 2, 2]);
    expect(sent[0]?.createdAt).toBe("2026-12-01T09:00:00.000Z");
  });

  it("are tried again on the next use after a failure", async () => {
    const { reporter, sent, errors, billing } = reporting();
    billing.failing = true;
    await reporter.used();
    billing.failing = false;
    await reporter.used();
    expect(errors).toHaveLength(1);
    expect(sent).toHaveLength(1);
  });

  it("leave nothing behind when the organisation is deleted", async () => {
    const { h, reporter, billing } = reporting();
    billing.during = () => { h.ok(ADA, { kind: "delete" }); };
    await reporter.used();
    expect(h.core.billedOrg()).toBeNull();
    expect(h.core.standing()).toEqual({ people: null, checkedAt: 0, readOnlyFrom: null });
  });
});

describe("an unpaid organisation", () => {
  it("warns only owners, and works as usual, during the 14 days", async () => {
    const { owe, restriction, rename } = reporting();
    await owe(14);
    expect([restriction(ADA), restriction(BOB), restriction(CY)]).toEqual(["due", undefined, undefined]);
    expect(rename().ok).toBe(true);
  });

  it("is read-only for everyone once billing confirms it after the deadline", async () => {
    const { h, reporter, owe, restriction, rename } = reporting();
    await owe(14);
    h.advance(14 * DAY);
    await reporter.confirm();
    expect([restriction(ADA), restriction(CY)]).toEqual(["read-only", "read-only"]);
    expect(rename()).toMatchObject({ ok: false, code: "forbidden", message: expect.stringContaining("read-only") });
    expect((h.ok(ADA, { kind: "detail" }) as OrgDetail).org.name).toBe("Acme");
  });

  it("is not locked by old news: paid just before the deadline, or billing unreachable after it", async () => {
    const { h, reporter, billing, owe, rename } = reporting();
    await owe(14);
    h.advance(15 * DAY);
    billing.failing = true;
    await reporter.confirm();
    expect(rename().ok).toBe(true);
    billing.failing = false;
    billing.readOnlyFrom = null;
    await reporter.confirm();
    expect(rename().ok).toBe(true);
  });

  it("is released by the next attempt after paying", async () => {
    const { h, reporter, billing, owe, rename } = reporting();
    await owe(-1);
    expect(rename().ok).toBe(false);
    billing.readOnlyFrom = null;
    h.advance(31_000);
    await reporter.confirm();
    expect(rename().ok).toBe(true);
  });

  it("can still tidy up, change who is in charge, leave and be deleted", async () => {
    const { h, owe } = reporting();
    await owe(-1);
    h.ok(ADA, { kind: "update-member", userId: BOB.userId, role: "owner" });
    h.ok(CY, { kind: "remove-member", userId: CY.userId });
    h.ok(BOB, { kind: "list-activity", before: null, limit: 10 });
    h.ok(BOB, { kind: "delete" });
  });

  it("stops new people, but tells someone with a bad invite only that", async () => {
    const { h, owe } = reporting();
    h.ok(ADA, { kind: "create-invite", codeHash: "good", input: { role: "member", email: null, emailDomain: null, expiresInHours: 24, maxUses: 1 } });
    await owe(-1);
    const newcomer = { ...CY, userId: "user_new" };
    expect(h.call(newcomer, { kind: "accept-invite", codeHash: "good" })).toMatchObject({ ok: false, message: expect.stringContaining("read-only") });
    expect(h.call(newcomer, { kind: "accept-invite", codeHash: "bad" })).toMatchObject({ ok: false, message: expect.not.stringContaining("read-only") });
    expect(h.core.memberRole("user_new")).toBeNull();
  });

  it("is never restricted by a server that does not charge", async () => {
    const { db, h, owe } = reporting();
    await owe(-1);
    const free = createOrgHubCore({ db, clock: { now: h.now }, ids: randomIds });
    expect(free.execute(ADA, { kind: "rename", name: "Free" }).result.ok).toBe(true);
    expect(free.execute(ADA, { kind: "detail" }).result).not.toHaveProperty("value.restriction");
  });
});
