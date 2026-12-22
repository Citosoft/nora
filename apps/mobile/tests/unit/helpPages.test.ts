import { describe, expect, it } from "vitest";
import { helpPage } from "@/state/helpPages";

describe("help pages", () => {
  it("keeps the privacy page honest about who carries the traffic", () => {
    const text = JSON.stringify(helpPage("privacy", { kind: "native" }));
    expect(text).toContain("not end-to-end encrypted");
    expect(text).toContain("Cloudflare");
    expect(text).toContain("Clerk");
  });

  it("explains installation for the browser in use, and says when it is already done", () => {
    expect(JSON.stringify(helpPage("home-screen", { kind: "ios-safari" }))).toContain("Share button");
    expect(JSON.stringify(helpPage("home-screen", { kind: "installed" }))).toContain("Already added");
  });

  it("has no page for an unknown topic", () => {
    expect(helpPage("nonsense", { kind: "desktop" })).toBeNull();
  });
});
