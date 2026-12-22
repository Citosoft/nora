import { describe, expect, it } from "vitest";
import { dictatedText, hearPhrase } from "@/state/dictation";

describe("dictation", () => {
  it("replaces guesses, keeps finished phrases and adds to what was typed", () => {
    let heard = hearPhrase({ settled: "Please", guess: "" }, "fix the", false);
    expect(dictatedText(heard)).toBe("Please fix the");
    heard = hearPhrase(heard, "fix the tests", true);
    heard = hearPhrase(heard, " and ship", false);
    expect(dictatedText(heard)).toBe("Please fix the tests and ship");
    expect(dictatedText(hearPhrase(heard, "", true))).toBe("Please fix the tests");
  });
});
