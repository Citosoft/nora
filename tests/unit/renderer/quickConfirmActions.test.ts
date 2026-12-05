import assert from "node:assert/strict";
import test from "node:test";
import { detectQuickConfirmActions } from "@/components/app/logic/quickConfirmActions";

test("detectQuickConfirmActions detects trailing Send? on a drafted message", () => {
  const draft = `Reauth didn’t stick — the webserver had been up ~23 days, so Ross’s authorize click still used the old scopes (no accounting.transactions). I’ve restarted it; needs another reauth on enable_xero_jwb / hsl (he said no CR Xero yet).

Draft for @rpage:

sorry mate — webserver was still on the old provider when you did those, so the auth url missed the new scope. i've bounced it; can you reauth enable_xero_jwb and hsl again when you get a mo?

Send?`;

  const actions = detectQuickConfirmActions(draft);
  assert.ok(actions);
  assert.deepEqual(actions.map((a) => [a.label, a.intent]), [
    ["Send", "confirm"],
    ["Don't send", "decline"]
  ]);
});

test("detectQuickConfirmActions handles formatted and lead-in action confirmations", () => {
  const push = detectQuickConfirmActions("All tests pass.\n\n**Should I commit and push?**");
  assert.equal(push?.[0]?.label, "Commit & push");
  assert.equal(push?.[1]?.intent, "decline");

  const deploy = detectQuickConfirmActions("Build succeeded. Want me to deploy to staging?");
  assert.equal(deploy?.[0]?.label, "Deploy");

  const proceed = detectQuickConfirmActions("I'll update 3 files.\n\nProceed?");
  assert.equal(proceed?.[0]?.label, "Proceed");
  assert.equal(proceed?.[1]?.label, "No");

  const soundGood = detectQuickConfirmActions("Does that look right?");
  assert.equal(soundGood?.[0]?.label, "Yes");
});

test("detectQuickConfirmActions ignores open-ended, multi-choice, and non-question messages", () => {
  assert.equal(detectQuickConfirmActions("What branch should I merge into?"), null);
  assert.equal(detectQuickConfirmActions("Should I use Redis or SQLite?"), null);
  assert.equal(detectQuickConfirmActions("Done! I sent the message."), null);
  assert.equal(detectQuickConfirmActions("```ts\nconst send = true;\n// Send?\n```"), null);
});
