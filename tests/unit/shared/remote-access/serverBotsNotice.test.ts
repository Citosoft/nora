import assert from "node:assert/strict";
import test from "node:test";
import { serverBotsEnded, serverBotsNotice, serverBotsStatus } from "@shared/remote-access/serverBotsNotice";
import type { AccountPlan, ServerBots } from "@shared/types/remote-access/plan.types";

const NOW = Date.parse("2026-12-30T10:00:00.000Z");
const plan = (serverBots: ServerBots): AccountPlan => ({ plan: "free", maxRuntimes: 3, serverBots, upgradeUrl: null });
const trial = (days: number) => plan({ kind: "trial", endsAt: new Date(NOW + days * 24 * 60 * 60 * 1000).toISOString() });

test("nothing is said while bots on servers are not limited or the plan is unknown", () => {
  for (const place of ["choosing", "list"] as const) {
    assert.equal(serverBotsNotice(null, place, NOW), null);
    assert.equal(serverBotsNotice(plan({ kind: "unlimited" }), place, NOW), null);
  }
});

test("the terms are said where a server is chosen, and in the list only near the end", () => {
  const available = plan({ kind: "trial-available", days: 14 });
  assert.match(serverBotsNotice(available, "choosing", NOW)?.text ?? "", /free to try for 14 days/);
  assert.equal(serverBotsNotice(available, "list", NOW), null);
  assert.match(serverBotsNotice(trial(10), "choosing", NOW)?.text ?? "", /^10 days left/);
  assert.match(serverBotsNotice(trial(0.5), "list", NOW)?.text ?? "", /^1 day left/);
  assert.equal(serverBotsNotice(trial(0), "list", NOW)?.ended, true);
});

test("the list says once that the trial has started, and reminds again near the end", () => {
  const started = serverBotsNotice(trial(14), "list", NOW);
  assert.match(started?.text ?? "", /has started\. It ends on 13 January\.$/);
  assert.ok(started?.startOf);
  const upgradeUrl = "https://teams.withnora.run/admin/plus";
  assert.equal(serverBotsNotice({ ...trial(14), upgradeUrl }, "list", NOW)?.upgradeUrl, upgradeUrl);
  assert.equal(serverBotsNotice(trial(14), "list", NOW, started.startOf), null);
  assert.equal(serverBotsNotice(trial(5), "list", NOW, started.startOf)?.startOf, null);
});

test("Settings always says where the account stands, unless nothing is limited", () => {
  assert.equal(serverBotsStatus(plan({ kind: "unlimited" }), NOW), null);
  assert.equal(serverBotsStatus({ ...plan({ kind: "unlimited" }), plan: "plus" }, NOW), "Included with Nora Plus.");
  assert.match(serverBotsStatus(plan({ kind: "trial-available", days: 14 }), NOW) ?? "", /^Free to try for 14 days/);
  assert.match(serverBotsStatus(trial(9), NOW) ?? "", /^9 days left/);
  assert.match(serverBotsStatus(trial(0), NOW) ?? "", /has ended/);
});

test("servers take bots on Nora Plus or a running trial, and while the plan is unknown", () => {
  for (const open of [null, plan({ kind: "unlimited" }), plan({ kind: "trial-available", days: 14 }), trial(0.1)]) assert.equal(serverBotsEnded(open, NOW), false);
  assert.equal(serverBotsEnded(trial(0), NOW), true);
});
