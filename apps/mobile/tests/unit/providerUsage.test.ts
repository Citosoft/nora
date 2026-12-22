import { describe, expect, it } from "vitest";
import { demoProviderUsage } from "@/demo/providerUsage";
import { summarizeUsage, usageMeter } from "@/state/providerUsage";

const [claude, codex, cursor] = demoProviderUsage("2026-12-21T10:00:00.000Z").providers;

describe("provider usage", () => {
  it("turns what is left into what is used, with the desktop's warning levels", () => {
    expect(claude!.windows.map(usageMeter)).toEqual([
      { id: "session", label: "Session", percentUsed: 42, tone: "normal", resets: "Resets 16:30" },
      { id: "weekly", label: "Weekly", percentUsed: 79, tone: "warning", resets: "Resets Fri 09:00" }
    ]);
    expect(usageMeter(codex!.windows[0]!).tone).toBe("critical");
    expect(usageMeter({ ...codex!.windows[0]!, resetsLabel: null }).resets).toBe("Reset time not reported");
  });

  it("summarizes the first two limits, or says why there are none", () => {
    const third = { ...claude!.windows[1]!, id: "opus", label: "Weekly (Opus)" };
    expect(summarizeUsage({ ...claude!, windows: [...claude!.windows, third] })).toBe("Session 42% used · Weekly 79% used");
    expect(summarizeUsage(cursor!)).toBe("Sign in to the Cursor desktop app to see Cursor usage here.");
    expect(summarizeUsage({ ...cursor!, notice: null })).toBe("No limits reported");
  });
});
