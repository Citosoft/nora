import { describe, expect, it } from "vitest";
import { dashboardHeadline, sameReport } from "@/state/dashboard";

describe("dashboard headline", () => {
  it("sums what needs you and what is running across online computers", () => {
    expect(dashboardHeadline({ a: { status: "online", needsYou: 1, running: 0 }, b: { status: "online", needsYou: 2, running: 1 }, c: { status: "offline" } }, ["a", "b", "c"]))
      .toBe("3 need you · 1 running");
    expect(dashboardHeadline({ a: { status: "online", needsYou: 1, running: 0 } }, ["a"])).toBe("1 needs you");
  });

  it("ignores computers that are no longer linked", () => {
    expect(dashboardHeadline({ a: { status: "online", needsYou: 0, running: 0 }, gone: { status: "online", needsYou: 4, running: 0 } }, ["a"])).toBe("Nothing needs you right now");
  });

  it("only says all is quiet once every computer has answered", () => {
    expect(dashboardHeadline({}, null)).toBe("Finding your computers…");
    expect(dashboardHeadline({}, [])).toBe("Connect a computer to get started");
    expect(dashboardHeadline({ a: { status: "online", needsYou: 0, running: 0 } }, ["a", "b"])).toBe("Checking your computers…");
    expect(dashboardHeadline({ a: { status: "offline" } }, ["a"])).toBe("Your computer is offline");
  });
});

it("spots reports that change nothing", () => {
  expect(sameReport(undefined, { status: "checking" })).toBe(false);
  expect(sameReport({ status: "offline" }, { status: "offline" })).toBe(true);
  expect(sameReport({ status: "online", needsYou: 1, running: 0 }, { status: "online", needsYou: 1, running: 1 })).toBe(false);
});
