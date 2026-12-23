import { describe, expect, it } from "vitest";
import { createDirectoryReporter } from "../src/core/directory";
import { ADA, BOB, createCoreHarness, CY, orgWith, ORG_ID } from "./fakes/coreHarness";
import { usageRecord } from "./fakes/usageRecords";
import type { DirectoryEntry, OrgDirectory } from "../src/types/directory.types";

const HOUR = 60 * 60 * 1000;

function reporting(directory: Partial<OrgDirectory> = {}) {
  const h = createCoreHarness();
  orgWith(h, [[BOB, "admin"], [CY, "member"]]);
  const saved = new Map<string, DirectoryEntry>();
  let saves = 0;
  const errors: unknown[] = [];
  const reporter = createDirectoryReporter({
    source: h.core, clock: { now: h.now }, onError: (error) => errors.push(error),
    directory: {
      async save(entry) { saves += 1; saved.set(entry.orgId, entry); },
      async addMissing(entry) { if (saved.has(entry.orgId)) return false; saved.set(entry.orgId, entry); return true; },
      async remove(orgId) { saved.delete(orgId); },
      ...directory
    }
  });
  return { h, reporter, saved, errors, saves: () => saves };
}

describe("organisation directory", () => {
  it("names owners only and counts everyone else", async () => {
    const { h, reporter, saved } = reporting();
    h.ok(CY, { kind: "ingest-usage", input: { records: [usageRecord("turn_0001", "2026-12-01T08:00:00.000Z"), usageRecord("turn_0002", "2026-12-01T08:10:00.000Z")] } });
    await reporter.used(true);
    expect(saved.get(ORG_ID)).toEqual({
      orgId: ORG_ID, name: "Acme", createdAt: "2026-12-01T09:00:00.000Z", owners: [{ name: "Ada", email: "ada@acme.com" }],
      roleCounts: { owner: 1, admin: 1, builder: 0, member: 1 }, libraryItems: 0, turns30d: 2, aiUsers30d: 1, tokens30d: 220
    });
    expect(JSON.stringify(saved.get(ORG_ID))).not.toMatch(/bob|cy@|weekly update/i);
  });

  it("reports use at most hourly and changes straight away", async () => {
    const { h, reporter, saves } = reporting();
    await reporter.used(false);
    await reporter.used(false);
    expect(saves()).toBe(1);
    await reporter.used(true);
    expect(saves()).toBe(2);
    h.advance(HOUR);
    await reporter.used(false);
    expect(saves()).toBe(3);
  });

  it("tries again on the next use after a failure", async () => {
    let failing = true;
    const { reporter, errors, saved } = reporting({ save: async (entry) => { if (failing) throw new Error("offline"); saved.set(entry.orgId, entry); } });
    await reporter.used(false);
    expect(errors).toHaveLength(1);
    failing = false;
    await reporter.used(false);
    expect(saved.size).toBe(1);
  });

  it("catches up on an unlisted organisation once, without counting it as used", async () => {
    const { h, reporter, saved, saves } = reporting();
    expect(await reporter.catchUp()).toBe("added");
    expect(await reporter.catchUp()).toBe("listed");
    expect(saves()).toBe(0);
    await reporter.used(false);
    expect(saves()).toBe(1);
    h.ok(ADA, { kind: "delete" });
    await reporter.deleted(ORG_ID);
    expect(await reporter.catchUp()).toBe("deleted");
    expect(saved.size).toBe(0);
  });

  it("says when a catch-up failed", async () => {
    const { reporter, errors } = reporting({ addMissing: async () => { throw new Error("offline"); } });
    expect(await reporter.catchUp()).toBe("failed");
    expect(errors).toHaveLength(1);
  });

  it("never brings a deleted organisation back", async () => {
    let failures = 2;
    const { h, reporter, saved, errors } = reporting({ remove: async (orgId) => { if (failures-- > 0) throw new Error("offline"); saved.delete(orgId); } });
    await reporter.used(true);
    h.ok(ADA, { kind: "delete" });
    await Promise.all([reporter.deleted(ORG_ID), reporter.used(true)]);
    expect(saved.size).toBe(0);
    expect(errors).toHaveLength(0);
  });
});
