import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test, { type TestContext } from "node:test";
import { BOTS_PAUSED_MESSAGE, createBotAllowance } from "@main/remote-access/botAllowance";
import { RUNTIME_ROUTES, runtimeInfoSchema } from "@shared/remote-access/runtimeApi";
import { bot } from "../../shared/bots/fixtures";
import { runtimeFixture } from "./runtimeFixture";

const NOW = Date.parse("2026-11-16T10:00:00Z");
const PAST = "2026-11-16T09:59:59.000Z";
const LATER = "2026-11-30T10:00:00.000Z";

function directory(t: TestContext): string {
  const created = mkdtempSync(path.join(os.tmpdir(), "nora-allowance-"));
  t.after(() => rmSync(created, { recursive: true, force: true }));
  return created;
}

test("the end date outlives a restart and only counts once it has passed", (t) => {
  const folder = directory(t);
  let now = NOW;
  const allowance = createBotAllowance(folder, () => now);
  assert.equal(allowance.paused(), null, "nothing is limited until a desktop says so");
  allowance.set(LATER);
  assert.equal(allowance.paused(), null);
  now = Date.parse(LATER);
  assert.equal(createBotAllowance(folder, () => now).paused(), BOTS_PAUSED_MESSAGE);
  allowance.set(null);
  assert.equal(createBotAllowance(folder, () => now).paused(), null);
  writeFileSync(path.join(folder, "bot-allowance.json"), "{broken");
  assert.equal(createBotAllowance(folder, () => now).paused(), null, "an unreadable file limits nothing");
});

test("only a server takes an end date, and says how many bots it has", async (t) => {
  const f = runtimeFixture(t);
  const capabilities = async () => runtimeInfoSchema.parse(await (await f.request(RUNTIME_ROUTES.info)).json()).capabilities;
  assert.equal((await capabilities()).includes("bots.allowance"), false);
  assert.equal((await f.request(RUNTIME_ROUTES.botAllowance, { until: PAST })).status, 503);
  f.options.botAllowance = createBotAllowance(directory(t), () => NOW);
  assert.equal((await capabilities()).includes("bots.allowance"), true);
  assert.deepEqual(await (await f.request(RUNTIME_ROUTES.botAllowance, { until: null })).json(), { bots: 0 }, "Nora is not counted");
  f.boot.personalization.bots = { global: [bot("ada")], workspaces: {} };
  assert.deepEqual(await (await f.request(RUNTIME_ROUTES.botAllowance, { until: LATER })).json(), { bots: 1 });
  assert.equal((await f.request(RUNTIME_ROUTES.botAllowance, { until: PAST }, { Authorization: "Bearer other.token.signature" })).status, 403);
  assert.equal(f.options.botAllowance.paused(), null);
});
