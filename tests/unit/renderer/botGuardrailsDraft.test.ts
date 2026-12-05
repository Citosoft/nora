import assert from "node:assert/strict";
import test from "node:test";
import { botGuardrailsDraft, guardrailsFromDraft } from "@/components/app/logic/botGuardrailsDraft";

test("default guardrails open with an overnight window in the given timezone and save as nothing", () => {
  const draft = botGuardrailsDraft(undefined, "America/New_York");
  assert.deepEqual(draft, {
    quietHours: { enabled: false, start: "22:00", end: "08:00", timezone: "America/New_York", policy: "defer" },
    autoPauseAfterFailures: "3",
    maxRunsPerDay: "",
    maxBudgetUsd: ""
  });
  assert.deepEqual(guardrailsFromDraft(draft), { ok: true, guardrails: undefined });
  assert.deepEqual(guardrailsFromDraft({ ...draft, autoPauseAfterFailures: "" }), { ok: true, guardrails: undefined }, "empty auto-pause uses the default");
});

test("non-default values are kept and quiet hours only save while enabled", () => {
  const draft = botGuardrailsDraft(undefined, "UTC");
  assert.deepEqual(guardrailsFromDraft({ ...draft, autoPauseAfterFailures: "0", maxRunsPerDay: " 40 ", maxBudgetUsd: " 2.50 " }),
    { ok: true, guardrails: { autoPauseAfterFailures: 0, maxRunsPerDay: 40, maxBudgetUsd: 2.5 } });
  const quiet = { ...draft.quietHours, enabled: true, policy: "skip" as const };
  assert.deepEqual(guardrailsFromDraft({ ...draft, quietHours: quiet }), { ok: true, guardrails: { quietHours: quiet } });
});

test("invalid fields report per-field errors", () => {
  const draft = botGuardrailsDraft(undefined, "UTC");
  const result = guardrailsFromDraft({
    quietHours: { enabled: true, start: "09:00", end: "09:00", timezone: "Mars/Olympus", policy: "defer" },
    autoPauseAfterFailures: "21",
    maxRunsPerDay: "1.5",
    maxBudgetUsd: "0"
  });
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.deepEqual(Object.keys(result.errors).sort(), ["autoPauseAfterFailures", "end", "maxBudgetUsd", "maxRunsPerDay", "timezone"]);
  assert.equal(result.errors.timezone, "Unknown timezone");
  const disabled = guardrailsFromDraft({ ...draft, quietHours: { ...draft.quietHours, timezone: "Mars/Olympus" } });
  assert.deepEqual(disabled, { ok: true, guardrails: undefined }, "disabled quiet hours are not validated or saved");
});
