import test from "node:test";
import assert from "node:assert/strict";
import { reviewPauseMessage } from "@/components/app/logic/workspace-home/reviewTiming";
import { homeFocusSchema } from "@shared/focus/home";
import { DEFAULT_TRIAGE_LIMITS } from "@shared/focus/limits";

test("Home names Nora’s own pacing rule and shows the first eligible local minute", () => {
  const nextReviewAt = Date.parse("2026-12-15T00:00:05Z");
  const expected = new Date("2026-12-15T00:01:00Z").toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" });
  for (const reason of ["daily", "interval"] as const) {
    const review = homeFocusSchema.parse({ status: "limited", actions: [], reason, nextReviewAt });
    assert.equal(review.status, "limited");
    const message = reviewPauseMessage(review, DEFAULT_TRIAGE_LIMITS);
    assert.match(message, reason === "daily" ? /Nora.*4 reviews per 24 hours/ : /Nora waits 1 hour/);
    assert.ok(message.includes(expected));
    assert.match(message, /Settings → AI → Home triage/);
    assert.doesNotMatch(message, /AI usage limit/);
  }
  assert.equal(homeFocusSchema.safeParse({ status: "limited", actions: [] }).success, false);
});
