import { describe, expect, it } from "vitest";
import { trialNote } from "@/logic/plusPage";

const NOW = Date.parse("2026-12-30T10:00:00.000Z");
const trial = { kind: "trial", endsAt: "2027-01-08T09:00:00.000Z" } as const;

describe("trial note", () => {
  it("says how long is left, or that it is over", () => {
    expect(trialNote({ state: "none", serverBots: trial }, NOW)).toMatch(/^9 days left .* ends on .*2027\.$/);
    expect(trialNote({ state: "ended", serverBots: trial }, Date.parse(trial.endsAt))).toContain("has ended");
    expect(trialNote({ state: "none", serverBots: { kind: "trial-available", days: 14 } }, NOW)).toContain("14 days");
  });

  it("says nothing to subscribers, or when nothing is limited or known", () => {
    expect(trialNote({ state: "active", serverBots: trial }, NOW)).toBeNull();
    expect(trialNote({ state: "none", serverBots: { kind: "unlimited" } }, NOW)).toBeNull();
    expect(trialNote({ state: "none", serverBots: null }, NOW)).toBeNull();
  });
});
