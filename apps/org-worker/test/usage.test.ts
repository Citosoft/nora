import { ingestUsageResponseSchema, usageSummarySchema } from "@shared/org-server/usage";
import { describe, expect, it } from "vitest";
import { ADA, BOB, createCoreHarness, CY, orgWith } from "./fakes/coreHarness";
import { usageRecord } from "./fakes/usageRecords";
import type { CoreHarness } from "./types/coreHarness.types";
import type { Actor } from "../src/types/core.types";
import type { UsageRecord, UsageSummaryQuery } from "@shared/types/org-server/usage.types";

const DAY_MS = 86_400_000;
/** The harness clock starts at 2026-12-01T09:00Z. */
const TODAY = "2026-12-01";
const RANGE: UsageSummaryQuery = { from: "2026-11-01", to: TODAY };

function ingest(h: CoreHarness, actor: Actor, records: UsageRecord[]) {
  return ingestUsageResponseSchema.parse(h.ok(actor, { kind: "ingest-usage", input: { records } }));
}

function summary(h: CoreHarness, actor: Actor, query: UsageSummaryQuery = RANGE) {
  return usageSummarySchema.parse(h.ok(actor, { kind: "usage-summary", query }));
}

/** Orgs start anonymous; tests that inspect `byMember` at org scope opt into naming members. */
function nameMembers(h: CoreHarness): void {
  h.ok(ADA, { kind: "update-policy", input: { rules: [], approvalWebhook: null, usageMemberView: "named" } });
}

function failure(h: CoreHarness, actor: Actor, query: UsageSummaryQuery): string {
  const result = h.call(actor, { kind: "usage-summary", query });
  return result.ok ? "ok" : result.code;
}

describe("usage ingest", () => {
  it("stores records under the caller, counting duplicates and out-of-window records", () => {
    const h = createCoreHarness();
    orgWith(h, [[BOB, "member"]]);
    nameMembers(h);
    const turn = usageRecord("turn_0001", "2026-12-01T08:00:00.000Z");
    const tooOld = usageRecord("turn_0002", "2025-10-26T23:59:59.000Z");
    const oldestKept = usageRecord("turn_0003", "2025-10-27T00:00:00.000Z");
    const tooFarAhead = usageRecord("turn_0004", new Date(h.now().getTime() + DAY_MS + 1_000).toISOString());
    expect(ingest(h, ADA, [turn, turn, tooOld, oldestKept, tooFarAhead])).toEqual({ accepted: 2, duplicates: 1, rejected: 2 });
    expect(ingest(h, ADA, [turn])).toEqual({ accepted: 0, duplicates: 1, rejected: 0 });
    // Record IDs are scoped to their owner, so another member's identical ID is a different record.
    expect(ingest(h, BOB, [turn])).toEqual({ accepted: 1, duplicates: 0, rejected: 0 });
    const byMember = summary(h, ADA).byMember.map((member) => [member.userId, member.runs]);
    expect(byMember).toEqual([[ADA.userId, 1], [BOB.userId, 1]]);
  });

  it("refuses non-members", () => {
    const h = createCoreHarness();
    orgWith(h);
    const result = h.call(CY, { kind: "ingest-usage", input: { records: [usageRecord("turn_0001", "2026-12-01T08:00:00.000Z")] } });
    expect(result.ok ? "ok" : result.code).toBe("not-found");
    expect(failure(h, CY, RANGE)).toBe("not-found");
  });

  it("prunes records once they leave the retention window", () => {
    const h = createCoreHarness();
    orgWith(h);
    const oldQuery = { from: "2025-10-28", to: "2025-10-28" };
    ingest(h, ADA, [usageRecord("turn_old1", "2025-10-28T12:00:00.000Z")]);
    expect(summary(h, ADA, oldQuery).totals.runs).toBe(1);
    h.advance(2 * DAY_MS);
    expect(summary(h, ADA, oldQuery).totals.runs).toBe(1);
    ingest(h, ADA, [usageRecord("turn_new1", h.now().toISOString())]);
    expect(summary(h, ADA, oldQuery).totals.runs).toBe(0);
  });

  it("does not add usage to the activity feed", () => {
    const h = createCoreHarness();
    orgWith(h);
    const before = h.core.latestSeq();
    ingest(h, ADA, [usageRecord("turn_0001", "2026-12-01T08:00:00.000Z")]);
    expect(h.core.latestSeq()).toBe(before);
  });
});

describe("usage summary", () => {
  it("shows the whole org to owners and admins and only their own usage to others", () => {
    const h = createCoreHarness();
    orgWith(h, [[BOB, "member"], [CY, "admin"]]);
    ingest(h, ADA, [usageRecord("turn_ada1", "2026-11-30T10:00:00.000Z")]);
    ingest(h, BOB, [usageRecord("turn_bob1", "2026-11-30T11:00:00.000Z"), usageRecord("turn_bob2", "2026-11-30T12:00:00.000Z")]);
    const mine = summary(h, BOB);
    expect(mine.scope).toBe("self");
    expect(mine.totals.runs).toBe(2);
    expect(mine.byMember.map((member) => member.userId)).toEqual([BOB.userId]);
    for (const viewer of [ADA, CY]) {
      const all = summary(h, viewer);
      expect(all.scope).toBe("org");
      expect(all.totals.runs).toBe(3);
      expect(all.totals.activeMembers).toBe(2);
    }
  });

  it("aggregates totals and every breakdown", () => {
    const h = createCoreHarness();
    orgWith(h, [[BOB, "member"]]);
    nameMembers(h);
    ingest(h, ADA, [
      usageRecord("turn_ada1", "2026-11-29T10:00:00.000Z", {
        tools: [{ name: "hubspot.search", category: "integration", calls: 3, failed: 1 }, { name: "Bash", category: "command", calls: 1, failed: 0 }]
      }),
      usageRecord("turn_ada2", "2026-11-30T10:00:00.000Z", {
        outcome: "failed", category: "research", origin: "bot", botName: "Scout", cost: { amount: 1.5, currency: "EUR" },
        tools: [{ name: "hubspot.search", category: "integration", calls: 2, failed: 0 }]
      }),
      // Outside the range, so it must not count anywhere.
      usageRecord("turn_ada3", "2026-10-31T10:00:00.000Z")
    ]);
    ingest(h, BOB, [
      usageRecord("turn_bob1", "2026-11-30T11:00:00.000Z", { provider: "codex", model: null, usage: null, cost: null })
    ]);
    const result = summary(h, ADA);

    expect(result.totals).toEqual({
      runs: 3, failedRuns: 1, inputTokens: 200, outputTokens: 20, durationMs: 6_000, activeMembers: 2,
      costs: [{ currency: "EUR", amount: 1.5 }, { currency: "USD", amount: 0.25 }]
    });
    expect(result.byDay).toEqual([
      { day: "2026-11-29", runs: 1, failedRuns: 0, activeMembers: 1 },
      { day: "2026-11-30", runs: 2, failedRuns: 1, activeMembers: 2 }
    ]);
    expect(result.byMember).toEqual([
      { userId: ADA.userId, name: "Ada", runs: 2, failedRuns: 1, durationMs: 4_000,
        costs: [{ currency: "EUR", amount: 1.5 }, { currency: "USD", amount: 0.25 }] },
      { userId: BOB.userId, name: "Bob", runs: 1, failedRuns: 0, durationMs: 2_000, costs: [] }
    ]);
    expect(result.byCategory).toEqual([
      { category: "writing", runs: 2, failedRuns: 0 },
      { category: "research", runs: 1, failedRuns: 1 }
    ]);
    expect(result.byModel).toEqual([
      { provider: "claude", model: "claude-sonnet", runs: 2, failedRuns: 1, inputTokens: 200, outputTokens: 20 },
      { provider: "codex", model: null, runs: 1, failedRuns: 0, inputTokens: 0, outputTokens: 0 }
    ]);
    expect(result.byOrigin).toEqual([
      { origin: "thread", botName: null, botAvatar: null, runs: 2, failedRuns: 0 },
      { origin: "bot", botName: "Scout", botAvatar: null, runs: 1, failedRuns: 1 }
    ]);
    expect(result.byTool).toEqual([
      { name: "hubspot.search", category: "integration", calls: 5, failed: 1 },
      { name: "Bash", category: "command", calls: 1, failed: 0 }
    ]);
  });

  it("shows each bot origin with the avatar from its most recent record", () => {
    const h = createCoreHarness();
    orgWith(h);
    const scout = (id: string, finishedAt: string, seed: number) =>
      usageRecord(id, finishedAt, { origin: "bot", botName: "Scout", botAvatar: { seed, shape: "star" } });
    // Uploaded out of order: the latest finish wins, not the last insert.
    ingest(h, ADA, [
      scout("turn_new1", "2026-11-30T12:00:00.000Z", 2),
      scout("turn_old1", "2026-11-29T12:00:00.000Z", 1),
      usageRecord("turn_ana1", "2026-11-30T10:00:00.000Z", { origin: "bot", botName: "Analyst", botAvatar: { seed: 5 } }),
      usageRecord("turn_ana2", "2026-11-30T11:00:00.000Z", { origin: "bot", botName: "Analyst", botAvatar: null })
    ]);
    const avatars = summary(h, ADA).byOrigin.map((entry) => [entry.botName, entry.botAvatar]);
    expect(avatars).toEqual([["Analyst", null], ["Scout", { seed: 2, shape: "star" }]]);
  });

  it("keeps the usage of members who have left, without their name", () => {
    const h = createCoreHarness();
    orgWith(h, [[BOB, "member"]]);
    nameMembers(h);
    ingest(h, BOB, [usageRecord("turn_bob1", "2026-11-30T11:00:00.000Z")]);
    h.ok(ADA, { kind: "remove-member", userId: BOB.userId });
    expect(summary(h, ADA).byMember).toEqual([expect.objectContaining({ userId: BOB.userId, name: null, runs: 1 })]);
  });

  it("leaves members unnamed at org scope unless the org names them, while members always see their own row", () => {
    const h = createCoreHarness();
    orgWith(h, [[BOB, "member"], [CY, "admin"]]);
    ingest(h, ADA, [usageRecord("turn_ada1", "2026-11-30T10:00:00.000Z")]);
    ingest(h, BOB, [usageRecord("turn_bob1", "2026-11-30T11:00:00.000Z")]);
    for (const viewer of [ADA, CY]) {
      const anonymous = summary(h, viewer);
      expect(anonymous).toMatchObject({ scope: "org", memberView: "anonymous", byMember: [] });
      expect(anonymous.totals).toMatchObject({ runs: 2, activeMembers: 2 });
    }
    const ownAnonymous = summary(h, BOB);
    expect(ownAnonymous).toMatchObject({ scope: "self", memberView: "anonymous" });
    expect(ownAnonymous.byMember.map((member) => member.userId)).toEqual([BOB.userId]);

    nameMembers(h);
    for (const viewer of [ADA, CY]) {
      const named = summary(h, viewer);
      expect(named.memberView).toBe("named");
      expect(named.byMember.map((member) => member.userId)).toEqual([ADA.userId, BOB.userId]);
    }
    const ownNamed = summary(h, BOB);
    expect(ownNamed).toMatchObject({ scope: "self", memberView: "named" });
    expect(ownNamed.byMember.map((member) => member.userId)).toEqual([BOB.userId]);
  });

  it("limits the range and refuses dates that do not exist", () => {
    const h = createCoreHarness();
    orgWith(h);
    expect(summary(h, ADA, { from: "2025-12-01", to: TODAY }).totals.runs).toBe(0);
    expect(failure(h, ADA, { from: "2025-11-30", to: TODAY })).toBe("invalid");
    expect(failure(h, ADA, { from: "2026-02-30", to: "2026-03-01" })).toBe("invalid");
  });
});
